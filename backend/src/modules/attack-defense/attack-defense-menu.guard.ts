import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { OracleService } from '../../database/oracle.service.js';
import type { AuthenticatedRequest } from '../auth/auth.types.js';

@Injectable()
export class AttackDefenseMenuGuard implements CanActivate {
  constructor(private readonly oracle: OracleService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user?.menuCodes.length) throw new ForbiddenException('Bạn không có quyền xem tấn công–phòng thủ');
    const menus = await this.oracle.executeQuery<{ MENU_ID: unknown }>(
      `SELECT MENU_ID FROM GLI_MENU WHERE RTRIM(TRIM(MENU_URL), '/') IN (:path, :relativePath)`,
      { path: '/dhsxkd/tancong-phongthu', relativePath: 'dhsxkd/tancong-phongthu' });
    if (!menus.some(row => user.menuCodes.includes(String(row.MENU_ID).trim()))) throw new ForbiddenException('Bạn không có quyền xem tấn công–phòng thủ');
    return true;
  }
}
