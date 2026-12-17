import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { OracleService } from '../../database/oracle.service.js';
import type { AuthenticatedRequest } from '../auth/auth.types.js';

@Injectable()
export class HuuTuyenMenuGuard implements CanActivate {
  constructor(private readonly oracle: OracleService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user?.menuCodes.length) throw new ForbiddenException('Bạn không có quyền xem dịch vụ hữu tuyến');
    const rows = await this.oracle.executeQuery<{ MENU_ID: unknown }>(
      `SELECT MENU_ID FROM GLI_MENU WHERE RTRIM(TRIM(MENU_URL), '/') IN (:path, :relativePath)`,
      { path: '/dhsxkd/huu-tuyen', relativePath: 'dhsxkd/huu-tuyen' });
    if (!rows.some(row => user.menuCodes.includes(String(row.MENU_ID).trim()))) {
      throw new ForbiddenException('Bạn không có quyền xem dịch vụ hữu tuyến');
    }
    return true;
  }
}
