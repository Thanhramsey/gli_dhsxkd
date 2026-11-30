import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AuthRepository } from './auth.repository.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { MenuService } from '../menu/menu.service.js';
import { hashPassword } from './password.js';

describe('Password login HTTP flow', () => {
  let app: INestApplication;
  let hash: string;
  const password = 'Initial password 123!';
  beforeAll(async () => {
    hash = await hashPassword(password);
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 'http-test-only-secret' })],
      controllers: [AuthController],
      providers: [AuthService, JwtAuthGuard,
        { provide: ConfigService, useValue: { get: (_key: string, fallback: unknown) => fallback, getOrThrow: () => 'http-test-only-secret' } },
        { provide: MenuService, useValue: { getPermissionCodes: async () => [] } },
        { provide: AuthRepository, useValue: {
          findByAccount: async () => ({ account: 'demo.user', userId: 'area:demo.user', passwordHash: hash, status: '1', groupIds: [], employee: {} }),
          updatePassword: async (_account: string, oldHash: string, newHash: string) => {
            if (oldHash !== hash) return false;
            hash = newHash; return true;
          },
        } },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(async () => { await app?.close(); });

  it('rejects account-only login, requires bearer headers, remembers and revokes old credentials', async () => {
    await request(app.getHttpServer()).post('/auth/login').send({ account: 'demo.user' }).expect(400);
    await request(app.getHttpServer()).post('/auth/login').send({ account: 'demo.user', password: 'wrong' }).expect(401);
    const login = await request(app.getHttpServer()).post('/auth/login').send({ account: 'demo.user', password, remember: true }).expect(200);
    const cookie = login.headers['set-cookie'][0];
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Max-Age=2592000');
    expect(login.headers['cache-control']).toBe('no-store');
    expect(login.body.tokenType).toBe('Bearer');
    expect(JSON.stringify(login.body)).not.toContain(hash);
    await request(app.getHttpServer()).get('/auth/me').set('Cookie', cookie).expect(401);
    await request(app.getHttpServer()).get('/auth/me').set('Authorization', `Bearer ${login.body.accessToken}`).expect(200);
    const restored = await request(app.getHttpServer()).post('/auth/session').set('Cookie', cookie).expect(200);
    expect(restored.body.accessToken).toBeTruthy();
    await request(app.getHttpServer()).post('/auth/change-password').set('Authorization', `Bearer ${login.body.accessToken}`)
      .send({ oldPassword: password, newPassword: 'New password 123!', confirmPassword: 'mismatch' }).expect(400);
    const changed = await request(app.getHttpServer()).post('/auth/change-password').set('Cookie', cookie)
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .send({ oldPassword: password, newPassword: 'New password 123!', confirmPassword: 'New password 123!' }).expect(200);
    expect(changed.headers['set-cookie'][0]).toContain('Max-Age=2592000');
    await request(app.getHttpServer()).get('/auth/me').set('Authorization', `Bearer ${login.body.accessToken}`).expect(401);
    await request(app.getHttpServer()).post('/auth/session').set('Cookie', cookie).expect(401);
    await request(app.getHttpServer()).get('/auth/me').set('Authorization', `Bearer ${changed.body.accessToken}`).expect(200);
    const fresh = await request(app.getHttpServer()).post('/auth/login').send({ account: 'demo.user', password: 'New password 123!' }).expect(200);
    expect(fresh.headers['set-cookie'][0]).not.toContain('Max-Age');
    const logout = await request(app.getHttpServer()).post('/auth/logout').expect(204);
    expect(logout.headers['set-cookie'][0]).toContain('Expires=Thu, 01 Jan 1970');
  });
});
