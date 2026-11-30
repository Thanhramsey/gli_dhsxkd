import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { MenuService } from '../menu/menu.service.js';
import { AuthRepository, type UserRecord } from './auth.repository.js';
import { AuthService } from './auth.service.js';
import { hashPassword, verifyPassword } from './password.js';

const userRecord: UserRecord = {
  passwordHash: null,
  userId: '101',
  account: 'demo.user',
  displayName: 'Người dùng demo',
  groupIds: ['3'],
  groupId: '3',
  groupName: 'Chuyên viên',
  status: '1',
  employeeId: '201',
  employeeCode: 'NV201',
  fullName: 'Nguyễn Văn Demo',
  title: 'Chuyên viên',
  phone: null,
  email: 'demo@example.test',
  unitId: '301',
  unitCode: 'DV01',
  unitName: 'Đơn vị demo',
  source: 'V_NGUOIDUNG_DIABAN',
};

describe('AuthService', () => {
  const password = 'Old password 123!';
  let record: UserRecord;
  let repository: { findByAccount: ReturnType<typeof vi.fn>; updatePassword: ReturnType<typeof vi.fn> };
  let service: AuthService;
  const jwt = new JwtService({ secret: 'test-only-secret-not-for-deployment' });
  beforeAll(async () => { userRecord.passwordHash = await hashPassword(password); });
  beforeEach(() => {
    record = { ...userRecord };
    repository = {
      findByAccount: vi.fn().mockImplementation(async () => record),
      updatePassword: vi.fn().mockImplementation(async (_account, _oldHash, newHash) => { record.passwordHash = newHash; return true; }),
    };
    service = new AuthService(repository as unknown as AuthRepository,
      { getPermissionCodes: vi.fn().mockResolvedValue(['HOME', 'MENU_MANAGEMENT']) } as unknown as MenuService,
      jwt,
      { get: (_key: string, fallback: unknown) => fallback, getOrThrow: () => 'test-only-secret-not-for-deployment' } as unknown as ConfigService);
  });

  it('requires a password and issues separate API/session tokens without exposing the password hash', async () => {
    const result = await service.login('demo.user', password);
    expect(result.user.employee.fullName).toBe('Nguyễn Văn Demo');
    expect(result.user.menuCodes).toEqual(['HOME', 'MENU_MANAGEMENT']);
    expect(JSON.stringify(result.user)).not.toContain('passwordHash');
    expect(jwt.verify(result.token).purpose).toBe('access');
    expect(jwt.verify(result.sessionToken).purpose).toBe('session');
    expect(jwt.verify(result.token).exp - jwt.verify(result.token).iat).toBe(28_800);
    expect(await service.resolveSession(jwt.verify(result.token))).toMatchObject({ account: 'demo.user' });
  });

  it('does not authorize wrong passwords, placeholders or inactive users', async () => {
    await expect(service.login('demo.user', 'wrong')).rejects.toThrow('Tài khoản hoặc mật khẩu');
    record.passwordHash = 'SSO_PENDING';
    await expect(service.login('demo.user', 'SSO_PENDING')).rejects.toThrow();
    record.passwordHash = userRecord.passwordHash;
    record.status = '0';
    await expect(service.login('demo.user', password)).rejects.toThrow();
  });

  it('accepts a provisioned nine-character password and permits changing it', async () => {
    const temporaryPassword = 'Test@2026';
    record.passwordHash = await hashPassword(temporaryPassword);
    expect((await service.login('demo.user', temporaryPassword)).user.account).toBe('demo.user');
    await service.changePassword('demo.user', { oldPassword: temporaryPassword, newPassword: 'Other@2026', confirmPassword: 'Other@2026' });
    expect(await verifyPassword('Other@2026', record.passwordHash)).toBe(true);
  });

  it('extends only the remembered session and rejects session tokens as API tokens', async () => {
    const result = await service.login('demo.user', password, true);
    const payload = jwt.verify(result.sessionToken);
    expect(payload.exp - payload.iat).toBe(2_592_000);
    await expect(service.resolveSession(payload)).rejects.toThrow();
    expect((await service.restoreSession(result.sessionToken)).user.account).toBe('demo.user');
    await expect(service.restoreSession(result.token)).rejects.toThrow();
  });

  it('changes the hash and revokes both old access and remembered session tokens', async () => {
    const before = await service.login('demo.user', password, true);
    const after = await service.changePassword('demo.user', { oldPassword: password, newPassword: 'New password 456!', confirmPassword: 'New password 456!' });
    expect(await verifyPassword('New password 456!', record.passwordHash)).toBe(true);
    expect(await verifyPassword(password, record.passwordHash)).toBe(false);
    await expect(service.resolveSession(jwt.verify(before.token))).rejects.toThrow();
    await expect(service.restoreSession(before.sessionToken)).rejects.toThrow();
    expect((await service.resolveSession(jwt.verify(after.token))).account).toBe('demo.user');
    await expect(service.resolveSession({ ...jwt.verify(after.token), passwordVersion: undefined })).rejects.toThrow();
  });

  it('rejects wrong old password, mismatched confirmation and concurrent password changes', async () => {
    await expect(service.changePassword('demo.user', { oldPassword: 'wrong', newPassword: 'New password 456!', confirmPassword: 'New password 456!' })).rejects.toThrow('Mật khẩu cũ');
    await expect(service.changePassword('demo.user', { oldPassword: password, newPassword: 'New password 456!', confirmPassword: 'mismatch' })).rejects.toThrow('không khớp');
    expect(repository.updatePassword).not.toHaveBeenCalled();
    repository.updatePassword.mockResolvedValue(false);
    await expect(service.changePassword('demo.user', { oldPassword: password, newPassword: 'New password 456!', confirmPassword: 'New password 456!' })).rejects.toThrow('đã thay đổi');
  });

  it('blocks repeated incorrect account login attempts before another password check', async () => {
    for (let index = 0; index < 5; index++) await expect(service.login('demo.user', 'wrong')).rejects.toThrow();
    await expect(service.login('DEMO.USER', password)).rejects.toThrow('15 phút');
    expect(repository.findByAccount).toHaveBeenCalledTimes(5);
  });
});
