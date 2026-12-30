import 'reflect-metadata';
import { UnauthorizedException, ValidationPipe, type ExecutionContext, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { OracleService } from '../../database/oracle.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { BusinessCnttController } from './business-cntt.controller.js';
import { BusinessCnttService, mapBusinessCnttRow } from './business-cntt.service.js';
import { BusinessCnttMenuGuard } from './business-cntt-menu.guard.js';

describe('Business CNTT report', () => {
  let app: INestApplication;
  const executeProcedure = vi.fn().mockResolvedValue({ outBinds: { P_RESULT: [] } });
  const executeQuery = vi.fn().mockResolvedValue([{ MENU_ID: 'business-cntt' }]);
  beforeAll(async () => {
    const module = await Test.createTestingModule({ controllers: [BusinessCnttController], providers: [
      BusinessCnttService, BusinessCnttMenuGuard, { provide: OracleService, useValue: { executeProcedure, executeQuery } },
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
  const post = (body: unknown, permission = 'business-cntt') => request(app.getHttpServer()).post('/dhsxkd/cntt/report').set('Authorization', permission).send(body);
  it('requires JWT and this exact menu, not the old CNTT or huu-tuyen permission', async () => {
    const body = { fromDate: '2026-11-01', toDate: '2026-11-30' };
    await request(app.getHttpServer()).post('/dhsxkd/cntt/report').send(body).expect(401);
    for (const permission of ['cntt', 'huu-tuyen']) await post(body, permission).expect(403);
    expect(executeProcedure).not.toHaveBeenCalled();
    expect(executeQuery).toHaveBeenCalledWith(expect.any(String), { path: '/dhsxkd/cntt', relativePath: 'dhsxkd/cntt' });
  });
  it('rejects invalid dates and arbitrary input before calling Oracle', async () => {
    for (const body of [
      {}, { fromDate: '2026-02-29', toDate: '2026-02-29' },
      { fromDate: '2026-11-31', toDate: '2026-11-31' },
      { fromDate: '2026-11-02', toDate: '2026-11-01' },
      { fromDate: '2026-11-01', toDate: '2026-12-01' },
      { fromDate: "2026-11-01' OR 1=1", toDate: '2026-11-01' },
      { fromDate: '2026-11-01', toDate: '2026-11-01', procedure: 'OTHER' },
    ]) await post(body).expect(400);
    expect(executeProcedure).not.toHaveBeenCalled();
  });
  it('binds verified procedure and date format; preserves both date boundaries and empty reports', async () => {
    const result = await post({ fromDate: '2028-02-01', toDate: '2028-02-29' }).expect(200);
    expect(result.body).toEqual({ fromDate: '2028-02-01', toDate: '2028-02-29', rows: [] });
    expect(executeProcedure).toHaveBeenCalledWith('NBH_CDS_NEW.DHXS_KINHDOANH_HUUTUYEN', 'BAO_CAO_CNTT', expect.objectContaining({
      P_TUNGAY: expect.objectContaining({ val: '01/02/2028' }), P_DENNGAY: expect.objectContaining({ val: '29/02/2028' }),
    }));
  });
  it('maps named fields without changing money, zeros, identity or local calendar day', () => {
    const row = mapBusinessCnttRow({ MA_DV: '237.701 ', TEN_DV: ' Unit ', TO_DV: 'Team', MA_NV: '0001', TEN_NV: 'Employee',
      MA_TB: '000002', TEN_TB: 'Customer', NGAY_HT: new Date(2026, 10, 1), LOAIHINH_TB: ' Service ',
      DOANH_THU: 1234567, DOANHTHU_TTC: 1234567, DOANHTHU_TBI: 0, DOANHTHU_A: null, DOANHTHU_B: 1234567, DOANHTHU_C: '0' }, 7);
    expect(row).toMatchObject({ id: 7, unitCode: '237.701', unitName: 'Unit', teamName: 'Team', employeeCode: '0001', subscriberCode: '000002',
      completedDate: '2026-11-01', service: 'Service', revenue: 1234567, prepaidRevenue: 1234567, equipmentRevenue: 0, groupARevenue: null, groupBRevenue: 1234567, groupCRevenue: 0 });
    expect(mapBusinessCnttRow({}, 8)).toMatchObject({ id: 8, completedDate: null, revenue: null, groupARevenue: null });
  });
  it('keeps source rows even if subscriber codes repeat, and reports missing cursors as unavailable', async () => {
    const row = { MA_TB: 'same', DOANH_THU: 5 };
    executeProcedure.mockResolvedValueOnce({ outBinds: { P_RESULT: [row, row] } });
    const response = await post({ fromDate: '2026-11-01', toDate: '2026-11-01' }).expect(200);
    expect(response.body.rows.map((item: { id: number }) => item.id)).toEqual([0, 1]);
    executeProcedure.mockResolvedValueOnce({ outBinds: {} });
    await post({ fromDate: '2026-11-01', toDate: '2026-11-01' }).expect(503);
  });
});
