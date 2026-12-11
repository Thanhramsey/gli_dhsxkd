import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { OracleService } from '../../database/oracle.service.js';
import type { AuthenticatedRequest } from '../auth/auth.types.js';

export const HrMenu = (menu: 'training' | 'recruitment' | 'upload') => SetMetadata('hrMenu', menu);
const MENU_PATHS = { training: '/daotao-tuyendung/dao-tao', recruitment: '/daotao-tuyendung/tuyen-dung', upload: '/daotao-tuyendung/upload' };
@Injectable()
export class HrMenuGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly oracle: OracleService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const menu = this.reflector.getAllAndOverride<'training' | 'recruitment' | 'upload'>('hrMenu', [context.getHandler(), context.getClass()]);
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!menu || !user?.menuCodes.length) throw new ForbiddenException('Bạn không có quyền xem báo cáo này');
    const rows = await this.oracle.executeQuery<{ MENU_ID: unknown }>(
      `SELECT MENU_ID FROM GLI_MENU WHERE RTRIM(TRIM(MENU_URL), '/') IN (:path, :relativePath)`,
      { path: MENU_PATHS[menu], relativePath: MENU_PATHS[menu].slice(1) });
    if (!rows.some(row => user.menuCodes.includes(String(row.MENU_ID).trim()))) throw new ForbiddenException('Bạn không có quyền xem báo cáo này');
    return true;
  }
}
