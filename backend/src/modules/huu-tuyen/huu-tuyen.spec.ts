import 'reflect-metadata';
import { UnauthorizedException, ValidationPipe, type ExecutionContext, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { OracleService } from '../../database/oracle.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { HuuTuyenController } from './huu-tuyen.controller.js';
import { HuuTuyenMenuGuard } from './huu-tuyen-menu.guard.js';
import { HuuTuyenService, mapHuuTuyenRow } from './huu-tuyen.service.js';

describe('Huu tuyen report', () => {
  let app: INestApplication;
  const executeProcedure = vi.fn().mockResolvedValue({ outBinds: { P_RESULT: [] } });
  beforeAll(async () => {
    const module = await Test.createTestingModule({ controllers: [HuuTuyenController], providers: [HuuTuyenService, HuuTuyenMenuGuard,
      { provide: OracleService, useValue: { executeProcedure, executeQuery: async () => [{ MENU_ID: 'huu-tuyen' }] } },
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
  beforeEach(() => executeProcedure.mockClear());
  it('requires JWT and the exact menu permission', async () => {
    const body = { fromDate: '2026-11-01', toDate: '2026-11-02' };
    await request(app.getHttpServer()).post('/dhsxkd/huu-tuyen/report').send(body).expect(401);
    await request(app.getHttpServer()).post('/dhsxkd/huu-tuyen/report').set('Authorization', 'other-menu').send(body).expect(403);
    expect(executeProcedure).not.toHaveBeenCalled();
  });
  it('rejects impossible dates, cross-month/year, reversed dates and arbitrary properties before Oracle', async () => {
    for (const input of [
      { fromDate: '2026-11-01', toDate: '2026-12-01' },
      { fromDate: '2026-12-31', toDate: '2027-01-01' },
      { fromDate: '2026-11-03', toDate: '2026-11-01' },
      { fromDate: '2026-02-29', toDate: '2026-02-29' },
      { fromDate: '2026-11-31', toDate: '2026-11-31' },
      { fromDate: "2026-11-01' OR 1=1", toDate: '2026-11-01' },
      { fromDate: '2026-11-01', toDate: '2026-11-01', procedure: 'OTHER' }, {},
    ]) await request(app.getHttpServer()).post('/dhsxkd/huu-tuyen/report').set('Authorization', 'huu-tuyen').send(input).expect(400);
    expect(executeProcedure).not.toHaveBeenCalled();
  });
  it('binds verified procedure dates including the end date, accepts a single day/leap day and returns empty data', async () => {
    for (const date of ['2026-11-30', '2028-02-29']) {
      const response = await request(app.getHttpServer()).post('/dhsxkd/huu-tuyen/report').set('Authorization', 'huu-tuyen').send({ fromDate: date, toDate: date }).expect(200);
      expect(response.body.rows).toEqual([]);
      expect(executeProcedure).toHaveBeenLastCalledWith('NBH_CDS_NEW.DHXS_KINHDOANH_HUUTUYEN', 'BAO_CAO_PTM', expect.objectContaining({
        P_TUNGAY: expect.objectContaining({ val: date.split('-').reverse().join('/') }),
        P_DENNGAY: expect.objectContaining({ val: date.split('-').reverse().join('/') }),
      }));
    }
  });
  it('keeps hosting/developing codes separate, preserves zero/null and local Oracle calendar dates', () => {
    const row = mapHuuTuyenRow({ MA_DV_TTVT: '237.301 ', TEN_DV_TTVT: 'TTVT A', MA_DV: '237.701', TEN_DV: 'VNPT A',
      MA_NV: '00001', TEN_NV: 'Example', NGAY_HT: new Date(2026, 10, 1, 0, 0, 0), LOAI_TB: 'Fiber',
      CUOC_TB_CHOT: 0, KE_HOACH_SL: null, KE_HOACH_DT: 0 }, 0);
    expect(row).toMatchObject({ id: 0, territoryCode: '237.301', unitCode: '237.701', employeeCode: '00001',
      completedDate: '2026-11-01', charge: 0, quantityPlan: null, revenuePlan: 0 });
    expect(mapHuuTuyenRow({}, 1)).toMatchObject({ id: 1, charge: null, quantityPlan: null, revenuePlan: null, completedDate: null });
  });
  it('does not disguise a missing cursor as a valid empty report', async () => {
    executeProcedure.mockResolvedValueOnce({ outBinds: {} });
    await request(app.getHttpServer()).post('/dhsxkd/huu-tuyen/report').set('Authorization', 'huu-tuyen')
      .send({ fromDate: '2026-11-01', toDate: '2026-11-01' }).expect(503);
  });
});
