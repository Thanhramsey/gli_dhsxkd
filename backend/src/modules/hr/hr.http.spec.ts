import 'reflect-metadata';
import { UnauthorizedException, ValidationPipe, type ExecutionContext, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { HrController } from './hr.controller.js';
import { HrService } from './hr.service.js';
import { HrMenuGuard } from './hr-menu.guard.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { OracleService } from '../../database/oracle.service.js';

describe('HR HTTP permission and validation boundary', () => {
  let app: INestApplication;
  const report = vi.fn().mockResolvedValue({ rows: [], total: 0 });
  beforeAll(async () => {
    const module = await Test.createTestingModule({ controllers: [HrController], providers: [HrMenuGuard,
      { provide: HrService, useValue: { training: report, recruitment: report, trainingOptions: async () => ({ courses: [], units: [] }) } },
      { provide: OracleService, useValue: { executeQuery: async (_sql: string, binds: { path: string }) => [{ MENU_ID: binds.path.endsWith('dao-tao') ? 'training-menu' : 'recruitment-menu' }] } },
    ] }).overrideGuard(JwtAuthGuard).useValue({ canActivate: (ctx: ExecutionContext) => {
      const req = ctx.switchToHttp().getRequest();
      if (!req.headers.authorization) throw new UnauthorizedException();
      req.user = { menuCodes: [req.headers.authorization] }; return true;
    } }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    await app.init();
  });
  afterAll(async () => { await app?.close(); });
  it('requires authentication and the correct menu rather than any menu', async () => {
    await request(app.getHttpServer()).get('/hr/training/options').expect(401);
    await request(app.getHttpServer()).get('/hr/training/options').set('Authorization', 'recruitment-menu').expect(403);
    await request(app.getHttpServer()).get('/hr/training/options').set('Authorization', 'training-menu').expect(200);
  });
  it('rejects invalid periods, unlimited pagination and arbitrary request properties', async () => {
    for (const extra of [{ month: 13 }, { year: 0 }, { page: 0 }, { pageSize: -1 }, { table: 'OTHER_TABLE' }]) {
      await request(app.getHttpServer()).post('/hr/recruitment/official/report').set('Authorization', 'recruitment-menu').send({ year: 2026, ...extra }).expect(400);
    }
  });
  it('accepts a valid period with bounded default pagination', async () => {
    await request(app.getHttpServer()).post('/hr/recruitment/probation/report').set('Authorization', 'recruitment-menu').send({ year: 2026, month: 9 }).expect(201);
    expect(report).toHaveBeenLastCalledWith('probation', expect.objectContaining({ year: 2026, month: 9, page: 1, pageSize: 20 }));
  });
  it('validates nested demographic filter names/types and preserves null for missing source data', async () => {
    for (const detailFilters of [{ sql: 'OTHER_TABLE' }, { gender: 123 }, { job: 'x'.repeat(501) }, 'invalid']) {
      await request(app.getHttpServer()).post('/hr/recruitment/collaborator/report').set('Authorization', 'recruitment-menu').send({ year: 2026, detailFilters }).expect(400);
    }
    await request(app.getHttpServer()).post('/hr/recruitment/collaborator/report').set('Authorization', 'recruitment-menu').send({ year: 2026, detailFilters: { qualification: null } }).expect(201);
    expect(report).toHaveBeenLastCalledWith('collaborator', expect.objectContaining({ detailFilters: expect.objectContaining({ qualification: null }) }));
  });
});
