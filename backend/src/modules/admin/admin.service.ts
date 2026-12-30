import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MenuService } from '../menu/menu.service.js';
import type { MenuItem } from '../menu/menu.types.js';
import { AdminRepository } from './admin.repository.js';
import { hashPassword } from '../auth/password.js';
import { ReportRuntimeService } from '../report-runtime/report-runtime.service.js';
import { REPORT_PATH } from '../report-runtime/report-runtime.config.js';
import type {
  AssignIdsDto,
  CreateGroupDto,
  CreateMenuDto,
  CreateReportDto,
  CreateReportGroupDto,
  CreateUserDto,
  UpdateGroupDto,
  UpdateMenuDto,
  UpdateReportDto,
  UpdateReportGroupDto,
  UpdateUserDto,
} from './dto/admin.dto.js';

@Injectable()
export class AdminService {
  constructor(
    private readonly repository: AdminRepository,
    private readonly menuService: MenuService,
    private readonly reportRuntime: ReportRuntimeService,
  ) {}

  users(search?: string) {
    return this.repository.findUsers(search);
  }

  employees(search?: string) {
    return this.repository.findEmployees(search);
  }

  async createUser(input: CreateUserDto): Promise<void> {
    const existing = (await this.repository.findUsers(input.account)).find(
      (user) => user.account.toUpperCase() === input.account.trim().toUpperCase(),
    );
    if (existing) throw new ConflictException('Mã người dùng đã tồn tại');
    await this.assertGroupsExist(input.groupIds);
    const affected = await this.repository.createUser({
      ...input,
      account: input.account.trim(),
      passwordHash: await hashPassword(input.password),
    });
    if (!affected) throw new BadRequestException('Nhân viên được chọn không tồn tại');
  }

  async updateUser(id: string, input: UpdateUserDto): Promise<void> {
    const current = (await this.repository.findUsers(id)).find(
      (user) => user.id === id,
    );
    if (!current) throw new NotFoundException('Không tìm thấy người dùng');
    const groupIds = input.groupIds ?? current.groupIds;
    await this.assertGroupsExist(groupIds);
    const affected = await this.repository.updateUser(id, {
      employeeId: input.employeeId ?? current.employeeId,
      status: input.status ?? current.status,
      groupIds,
    });
    if (!affected) throw new NotFoundException('Không tìm thấy người dùng');
  }

  async deleteUser(id: string): Promise<void> {
    const current = (await this.repository.findUsers(id)).find(
      (user) => user.id === id,
    );
    if (!current) throw new NotFoundException('Không tìm thấy người dùng');
    await this.repository.deleteUser(current.account);
  }

  groups() {
    return this.repository.findGroups();
  }

  async createGroup(input: CreateGroupDto): Promise<void> {
    const duplicate = (await this.repository.findGroups()).some(
      (group) => group.name.toUpperCase() === input.name.trim().toUpperCase(),
    );
    if (duplicate) throw new ConflictException('Tên nhóm đã tồn tại');
    await this.repository.createGroup(input.name.trim());
  }

  async updateGroup(id: string, input: UpdateGroupDto): Promise<void> {
    const groups = await this.repository.findGroups();
    if (!groups.some((group) => group.id === id)) {
      throw new NotFoundException('Không tìm thấy nhóm người dùng');
    }
    if (
      groups.some(
        (group) =>
          group.id !== id &&
          group.name.toUpperCase() === input.name.trim().toUpperCase(),
      )
    ) {
      throw new ConflictException('Tên nhóm đã tồn tại');
    }
    await this.repository.updateGroup(id, input.name.trim());
  }

  async deleteGroup(id: string): Promise<void> {
    const affected = await this.repository.deleteGroup(id);
    if (!affected) throw new NotFoundException('Không tìm thấy nhóm người dùng');
  }

  async assignGroupMenus(id: string, input: AssignIdsDto): Promise<void> {
    if (!(await this.repository.findGroups()).some((group) => group.id === id)) {
      throw new NotFoundException('Không tìm thấy nhóm người dùng');
    }
    const validIds = new Set(this.flatten(await this.menuService.getCatalog()).map((menu) => menu.id));
    if (input.ids.some((menuId) => !validIds.has(menuId))) {
      throw new BadRequestException('Danh sách chứa menu không tồn tại');
    }
    await this.repository.assignGroupMenus(id, input.ids);
  }

  reportGroups() {
    return this.repository.findReportGroups();
  }

  async createReportGroup(input: CreateReportGroupDto): Promise<void> {
    const name = input.name.trim();
    if ((await this.repository.findReportGroups()).some(
      (group) => group.name.toUpperCase() === name.toUpperCase(),
    )) {
      throw new ConflictException('Tên nhóm báo cáo đã tồn tại');
    }
    await this.assertGroupMenu(input.menuId);
    await this.repository.createReportGroup({ name, note: input.note?.trim(), menuId: input.menuId });
  }

  async updateReportGroup(
    id: string,
    input: UpdateReportGroupDto,
  ): Promise<void> {
    const groups = await this.repository.findReportGroups();
    const current = groups.find((group) => group.id === id);
    if (!current) throw new NotFoundException('Không tìm thấy nhóm báo cáo');
    const name = input.name?.trim() ?? current.name;
    if (groups.some(
      (group) => group.id !== id && group.name.toUpperCase() === name.toUpperCase(),
    )) {
      throw new ConflictException('Tên nhóm báo cáo đã tồn tại');
    }
    const affected = await this.repository.updateReportGroup(id, {
      name,
      note: input.note === undefined ? current.note ?? undefined : input.note.trim(),
      menuId: await this.assertGroupMenu(input.menuId === undefined ? current.menuId ?? undefined : input.menuId, id),
    });
    if (!affected) throw new NotFoundException('Không tìm thấy nhóm báo cáo');
  }

  async deleteReportGroup(id: string): Promise<void> {
    if (await this.repository.countReportsInGroup(id)) {
      throw new ConflictException('Không thể xóa nhóm đang có báo cáo');
    }
    const affected = await this.repository.deleteReportGroup(id);
    if (!affected) throw new NotFoundException('Không tìm thấy nhóm báo cáo');
  }

  reports(search?: string, groupId?: string) {
    return this.repository.findReports(search, groupId);
  }

  async createReport(input: CreateReportDto): Promise<void> {
    if (input.runtime && !input.groupId) throw new BadRequestException('Cần chọn nhóm cho báo cáo');
    await this.assertReportGroupExists(input.groupId);
    if (input.runtime) input.runtime = await this.reportRuntime.validate(input.runtime) as unknown as Record<string, unknown>;
    await this.repository.createReport(this.normalizeReport(input));
  }

  async updateReport(id: string, input: UpdateReportDto): Promise<void> {
    if (input.runtime && !input.groupId) throw new BadRequestException('Cần chọn nhóm cho báo cáo');
    if (!(await this.repository.reportExists(id))) {
      throw new NotFoundException('Không tìm thấy báo cáo');
    }
    await this.assertReportGroupExists(input.groupId);
    if (input.runtime) input.runtime = await this.reportRuntime.validate(input.runtime, id) as unknown as Record<string, unknown>;
    const affected = await this.repository.updateReport(id, this.normalizeReport(input));
    if (!affected) throw new NotFoundException('Không tìm thấy báo cáo');
  }

  async deleteReport(id: string): Promise<void> {
    const affected = await this.repository.deleteReport(id);
    if (!affected) throw new NotFoundException('Không tìm thấy báo cáo');
  }

  menuCatalog() {
    return this.menuService.getCatalog();
  }

  async createMenu(input: CreateMenuDto): Promise<void> {
    await this.assertParentMenu(input.parentId);
    await this.repository.createMenu(input);
  }

  async updateMenu(id: string, input: UpdateMenuDto): Promise<void> {
    const catalog = await this.menuService.getCatalog();
    const menus = this.flatten(catalog);
    const current = menus.find((menu) => menu.id === id);
    if (!current) throw new NotFoundException('Không tìm thấy menu');
    const parentId = input.parentId === undefined ? current.parentId : input.parentId || null;
    const linkedGroups = await this.repository.findReportGroups();
    if (linkedGroups.some(group => group.menuId === id)) {
      const nextUrl = input.url === undefined ? current.path : input.url;
      const path = nextUrl?.startsWith('/') ? nextUrl : `/${nextUrl ?? ''}`;
      if (!REPORT_PATH.test(path) || (input.isHeading ?? current.isHeading)) throw new BadRequestException('Menu đang gán nhóm báo cáo phải có URL /bao-cao/... và không là tiêu đề');
      if (linkedGroups.some(group => group.menuId !== id && group.menuPath && `/${group.menuPath.replace(/^\//,'').replace(/\/$/,'')}` === path)) throw new ConflictException('URL này đã thuộc nhóm báo cáo khác');
    }
    if (parentId === id) throw new BadRequestException('Menu không thể là cha của chính nó');
    const currentNode = this.findNode(catalog, id);
    if (parentId && currentNode && this.flatten(currentNode.children).some((menu) => menu.id === parentId)) {
      throw new BadRequestException('Không thể chuyển menu vào một menu con của nó');
    }
    await this.assertParentMenu(parentId ?? undefined);
    const affected = await this.repository.updateMenu(id, {
      name: input.name?.trim() ?? current.name,
      url: input.url === undefined ? current.path : input.url || null,
      parentId,
      orderIndex: input.orderIndex ?? current.orderNo,
      icon: input.icon === undefined ? current.icon : input.icon || null,
      isHeading: input.isHeading ?? current.isHeading,
    });
    if (!affected) throw new NotFoundException('Không tìm thấy menu');
  }

  async deleteMenu(id: string): Promise<void> {
    if ((await this.repository.findReportGroups()).some(group => group.menuId === id)) throw new ConflictException('Menu đang gán cho nhóm báo cáo; hãy bỏ liên kết trước');
    if (await this.repository.countMenuChildren(id)) {
      throw new ConflictException('Hãy xóa hoặc chuyển các menu con trước');
    }
    const affected = await this.repository.deleteMenu(id);
    if (!affected) throw new NotFoundException('Không tìm thấy menu');
  }

  private async assertGroupsExist(groupIds: string[]): Promise<void> {
    const existing = new Set((await this.repository.findGroups()).map((group) => group.id));
    if (groupIds.some((id) => !existing.has(id))) {
      throw new BadRequestException('Danh sách chứa nhóm người dùng không tồn tại');
    }
  }

  private async assertReportGroupExists(groupId?: string): Promise<void> {
    if (!groupId) return;
    if (!(await this.repository.findReportGroups()).some((group) => group.id === groupId)) {
      throw new BadRequestException('Nhóm báo cáo không tồn tại');
    }
  }

  private async assertGroupMenu(menuId?: string, groupId?: string): Promise<string | undefined> {
    if (!menuId) return undefined;
    const menu = this.flatten(await this.menuService.getCatalog()).find(item => item.id === menuId);
    const path = menu?.path?.startsWith('/') ? menu.path : `/${menu?.path ?? ''}`;
    if (!menu || menu.isHeading || !REPORT_PATH.test(path)) throw new BadRequestException('Chọn menu báo cáo có URL /bao-cao/...');
    if ((await this.repository.findReportGroups()).some(group => group.id !== groupId && (group.menuId === menuId || (group.menuPath && `/${group.menuPath.replace(/^\//,'').replace(/\/$/,'')}` === path)))) throw new ConflictException('Menu/URL này đã gán cho nhóm báo cáo khác');
    return menuId;
  }

  private normalizeReport(input: CreateReportDto | UpdateReportDto) {
    if (input.runtime) return { name: input.name.trim(), groupId: input.groupId?.trim(), sql: JSON.stringify(input.runtime), tm4: '0', tm6: '0', tm7: '0', procedurePackage: '1', reportView: '1', reportExport: input.runtime.excel || input.runtime.pdf ? '1' : '0' };
    // Legacy fields are NUMBER columns in Oracle; do not save identifiers or URLs into them.
    for (const key of ['tm1','tm2','tm3','tm4','tm5','tm6','tm7','reportView','reportExport','procedurePackage'] as const) {
      if (input[key]?.trim() && !/^\d+$/.test(input[key]!.trim())) throw new BadRequestException(`${key} chỉ nhận mã số; dùng cấu hình báo cáo để khai báo tham số/URL/procedure`);
    }
    return {
      name: input.name.trim(),
      sql: input.sql?.trim(),
      tm1: input.tm1?.trim(),
      tm2: input.tm2?.trim(),
      tm3: input.tm3?.trim(),
      tm4: input.tm4?.trim(),
      tm5: input.tm5?.trim(),
      tm6: input.tm6?.trim(),
      tm7: input.tm7?.trim(),
      reportView: input.reportView?.trim(),
      reportExport: input.reportExport?.trim(),
      groupId: input.groupId?.trim(),
      procedurePackage: input.procedurePackage?.trim(),
    };
  }

  private async assertParentMenu(parentId?: string): Promise<void> {
    if (!parentId) return;
    const exists = this.flatten(await this.menuService.getCatalog()).some(
      (menu) => menu.id === parentId,
    );
    if (!exists) throw new BadRequestException('Menu cha không tồn tại');
  }

  private flatten(items: MenuItem[]): MenuItem[] {
    return items.flatMap((item) => [item, ...this.flatten(item.children)]);
  }

  private findNode(items: MenuItem[], id: string): MenuItem | undefined {
    for (const item of items) {
      if (item.id === id) return item;
      const child = this.findNode(item.children, id);
      if (child) return child;
    }
    return undefined;
  }
}
