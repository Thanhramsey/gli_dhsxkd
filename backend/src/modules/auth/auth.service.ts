import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { MenuService } from '../menu/menu.service.js';
import { AuthRepository, UserRecord } from './auth.repository.js';
import { AuthenticatedUser, SessionPayload } from './auth.types.js';
import { hashPassword, passwordVersion, verifyPassword } from './password.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';

@Injectable()
export class AuthService {
  private readonly attempts = new Map<string, { count: number; expires: number }>();
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly menuService: MenuService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async login(
    account: string,
    password: string,
    remember = false,
  ) {
    const key = account.trim().toUpperCase();
    const now = Date.now();
    for (const [entry, attempt] of this.attempts) if (attempt.expires <= now) this.attempts.delete(entry);
    const attempt = this.attempts.get(key);
    if ((attempt?.count ?? 0) >= 5) throw new UnauthorizedException('Đăng nhập sai nhiều lần. Vui lòng thử lại sau 15 phút.');
    const record = await this.authRepository.findByAccount(account);
    if (!record || !this.isActive(record.status) || !await verifyPassword(password, record.passwordHash)) {
      if (this.attempts.size >= 10_000 && !attempt) this.attempts.delete(this.attempts.keys().next().value!);
      this.attempts.set(key, { count: (attempt?.count ?? 0) + 1, expires: attempt?.expires ?? now + 900_000 });
      throw new UnauthorizedException('Tài khoản hoặc mật khẩu không đúng, hoặc tài khoản đã ngừng hoạt động');
    }
    this.attempts.delete(key);
    return this.issueTokens(record, remember);
  }

  private async issueTokens(record: UserRecord, remember = false) {
    const user = await this.toAuthenticatedUser(record);
    const payload: SessionPayload = {
      passwordVersion: passwordVersion(record.passwordHash!, this.configService.getOrThrow<string>('app.jwtSecret')),
      purpose: 'access',
      sub: user.userId,
      account: user.account,
      groupIds: user.groupIds,
      groupId: user.groupId,
    };
    const expiresIn = this.configService.get<number>('app.sessionTtlSeconds', 28_800);
    const token = await this.jwtService.signAsync(payload, { expiresIn });
    const sessionToken = await this.jwtService.signAsync({ ...payload, purpose: 'session', remember }, {
      expiresIn: remember ? this.configService.get<number>('app.rememberTtlSeconds', 2_592_000) : expiresIn,
    });
    return { token, sessionToken, expiresIn, user, remember };
  }

  async restoreSession(token: string) {
    let payload: SessionPayload;
    try { payload = await this.jwtService.verifyAsync<SessionPayload>(token); }
    catch { throw new UnauthorizedException('Phiên đăng nhập đã hết hạn'); }
    if (payload.purpose !== 'session') throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    const record = await this.validSessionRecord(payload);
    const result = await this.issueTokens(record);
    return { token: result.token, expiresIn: result.expiresIn, user: result.user };
  }

  async changePassword(account: string, input: ChangePasswordDto, sessionToken?: string) {
    if (input.newPassword !== input.confirmPassword) throw new BadRequestException('Mật khẩu nhập lại không khớp');
    if (input.newPassword === input.oldPassword) throw new BadRequestException('Mật khẩu mới phải khác mật khẩu cũ');
    const record = await this.authRepository.findByAccount(account);
    if (!record || !this.isActive(record.status) || !await verifyPassword(input.oldPassword, record.passwordHash)) {
      throw new BadRequestException('Mật khẩu cũ không đúng');
    }
    let remember = false;
    if (sessionToken) {
      try {
        const session = await this.jwtService.verifyAsync<SessionPayload>(sessionToken);
        remember = session.purpose === 'session' && session.account === record.account && session.remember === true &&
          session.passwordVersion === passwordVersion(record.passwordHash!, this.configService.getOrThrow<string>('app.jwtSecret'));
      } catch { /* An expired remember cookie does not prevent an authenticated password change. */ }
    }
    const newHash = await hashPassword(input.newPassword);
    if (!await this.authRepository.updatePassword(record.account, record.passwordHash!, newHash)) {
      throw new BadRequestException('Mật khẩu đã thay đổi. Vui lòng đăng nhập lại.');
    }
    return this.issueTokens({ ...record, passwordHash: newHash }, remember);
  }

  async resolveSession(payload: SessionPayload): Promise<AuthenticatedUser> {
    if (payload.purpose !== 'access') throw new UnauthorizedException('Token không hợp lệ');
    return this.toAuthenticatedUser(await this.validSessionRecord(payload));
  }

  private async validSessionRecord(payload: SessionPayload): Promise<UserRecord> {
    const record = await this.authRepository.findByAccount(payload.account);
    if (!record || !this.isActive(record.status) || !record.passwordHash || !payload.passwordVersion ||
      payload.passwordVersion !== passwordVersion(record.passwordHash, this.configService.getOrThrow<string>('app.jwtSecret'))) {
      throw new UnauthorizedException('Phiên đăng nhập không còn hợp lệ');
    }
    return record;
  }

  private async toAuthenticatedUser(
    record: UserRecord,
  ): Promise<AuthenticatedUser> {
    const menuCodes = record.groupIds.length
      ? await this.menuService.getPermissionCodes(record.groupIds)
      : [];
    return {
      userId: record.userId,
      account: record.account,
      displayName: record.displayName,
      groupIds: record.groupIds,
      groupId: record.groupId,
      groupName: record.groupName,
      employee: {
        employeeId: record.employeeId,
        employeeCode: record.employeeCode,
        fullName: record.fullName,
        title: record.title,
        phone: record.phone,
        email: record.email,
        unitId: record.unitId,
        unitCode: record.unitCode,
        unitName: record.unitName,
      },
      menuCodes,
      source: record.source,
    };
  }

  private isActive(status: string | null): boolean {
    if (status === null) return true;
    return !['0', 'N', 'INACTIVE', 'LOCKED'].includes(status.toUpperCase());
  }
}
