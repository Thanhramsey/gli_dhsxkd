import 'reflect-metadata';
import { UnauthorizedException, ValidationPipe, type ExecutionContext, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { OracleService } from '../../database/oracle.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { AttackDefenseController } from './attack-defense.controller.js';
import { AttackDefenseMenuGuard } from './attack-defense-menu.guard.js';
import { AttackDefenseService, mapAttackDefenseRow, previousOracleDate } from './attack-defense.service.js';
import { recentTerminationRanges } from './recent-terminations.dto.js';

describe('Attack defense report', () => {
  let app: INestApplication;
  const executeProcedure = vi.fn().mockResolvedValue({ outBinds: { P_RESULT: [] } });
  const executeQuery = vi.fn().mockResolvedValue([{ MENU_ID: 'attack-defense' }]);
  beforeAll(async () => {
    const module = await Test.createTestingModule({ controllers: [AttackDefenseController], providers: [
      AttackDefenseService, AttackDefenseMenuGuard, { provide: OracleService, useValue: { executeProcedure, executeQuery } },
    ] }).overrideGuard(JwtAuthGuard).useValue({ canActivate: (ctx: ExecutionContext) => {
      const req = ctx.switchToHttp().getRequest();
      if (!req.headers.authorization) throw new UnauthorizedException();
      req.user = { menuCodes: [req.headers.authorization] }; return true;
    } }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true })); await app.init();
  });
  afterAll(async () => { await app?.close(); });
  beforeEach(() => executeProcedure.mockClear());
  const post = (body: unknown, permission = 'attack-defense') => request(app.getHttpServer()).post('/dhsxkd/tancong-phongthu/report').set('Authorization', permission).send(body);
  it('requires login and the exact menu URL permission', async () => {
    const body = { fromDate: '2026-12-01', toDate: '2026-12-20' };
    await request(app.getHttpServer()).post('/dhsxkd/tancong-phongthu/report').send(body).expect(401);
    await post(body, 'huu-tuyen').expect(403);
    expect(executeProcedure).not.toHaveBeenCalled();
    expect(executeQuery).toHaveBeenCalledWith(expect.any(String), { path: '/dhsxkd/tancong-phongthu', relativePath: 'dhsxkd/tancong-phongthu' });
  });
  it('rejects invalid/reversed/cross-month dates and arbitrary SQL/proc input before querying', async () => {
    for (const body of [{}, { fromDate: '2026-02-29', toDate: '2026-02-29' },
      { fromDate: '2026-12-20', toDate: '2026-12-01' }, { fromDate: '2026-12-01', toDate: '2027-01-01' },
      { fromDate: "2026-12-01' OR 1=1", toDate: '2026-12-20' }, { fromDate: '2026-12-01', toDate: '2026-12-20', procedure: 'OTHER' },
    ]) await post(body).expect(400);
    expect(executeProcedure).not.toHaveBeenCalled();
  });
  it('uses DATE binds at local midnight; lets the proc apply the inclusive end and compare its prior period', async () => {
    const response = await post({ fromDate: '2026-12-01', toDate: '2026-12-20' }).expect(200);
    expect(response.body).toEqual({ fromDate: '2026-12-01', toDate: '2026-12-20', previousFromDate: '2026-11-01', previousToDate: '2026-11-20', rows: [] });
    expect(executeProcedure).toHaveBeenCalledWith('NBH_CDS_NEW.DHXS_KINHDOANH_HUUTUYEN', 'MA_TRAN_PHONG_THU_TAN_CONG', expect.objectContaining({
      P_TUNGAY: expect.objectContaining({ val: new Date(2026, 11, 1) }), P_DENNGAY: expect.objectContaining({ val: new Date(2026, 11, 20) }),
    }));
  });
  it('matches Oracle ADD_MONTHS at month ends, leap years and year boundaries', () => {
    expect(previousOracleDate('2026-11-30')).toBe('2026-10-31');
    expect(previousOracleDate('2026-03-31')).toBe('2026-02-28');
    expect(previousOracleDate('2028-03-31')).toBe('2028-02-29');
    expect(previousOracleDate('2026-01-01')).toBe('2025-12-01');
    expect(previousOracleDate('2026-12-20')).toBe('2026-11-20');
  });
  it('builds complete consecutive 3/5/7-day windows across months, leap days and years',()=>{
    expect(recentTerminationRanges({toDate:'2026-12-30',days:7})).toEqual({days:7,fromDate:'2026-12-24',toDate:'2026-12-30',previousFromDate:'2026-12-17',previousToDate:'2026-12-23',exclusiveEnd:'2026-12-31'});
    expect(recentTerminationRanges({toDate:'2027-01-02',days:3})).toMatchObject({fromDate:'2026-12-31',previousFromDate:'2026-12-28',previousToDate:'2026-12-30'});
    expect(recentTerminationRanges({toDate:'2028-03-01',days:5})).toMatchObject({fromDate:'2028-02-26',previousFromDate:'2028-02-21',previousToDate:'2028-02-25'});
    expect(()=>recentTerminationRanges({toDate:'2026-02-30',days:7})).toThrow();
  });
  it('protects the recent endpoint with the same menu and validates its exact date/window body',async()=>{
    const url='/dhsxkd/tancong-phongthu/recent-terminations';
    await request(app.getHttpServer()).post(url).send({toDate:'2026-12-30',days:7}).expect(401);
    await request(app.getHttpServer()).post(url).set('Authorization','other').send({toDate:'2026-12-30',days:7}).expect(403);
    for(const body of [{toDate:'2026-02-30',days:7},{toDate:'2026-12-30',days:4},{toDate:"2026-12-30' OR 1=1",days:3},{toDate:'2026-12-30',days:5,sql:'SELECT 1'}])await request(app.getHttpServer()).post(url).set('Authorization','attack-defense').send(body).expect(400);
    expect(executeProcedure).not.toHaveBeenCalled();
  });
  it('queries only aggregated recent terminations with typed dates and preserves partition/unit/area identity',async()=>{
    const query=vi.fn().mockResolvedValue([{PHANVUNG_ID:6,MA_DV:'237.301',TEN_DV:'Unit',KHUVUC_ID:9,NOW_ALL:12,BEFORE_ALL:0,NOW_FIBER:8,BEFORE_FIBER:0}]);
    const service=new AttackDefenseService({executeQuery:query} as unknown as OracleService);
    const r=await service.recentTerminations({toDate:'2027-01-02',days:3});
    expect(r.rows[0]).toMatchObject({partitionCode:'6',unitCode:'237.301',areaCode:'9',services:{all:{current:12,previous:0},fiber:{current:8,previous:0}}});
    const [sql,binds]=query.mock.calls[0]!;expect(sql).toContain('COUNT(DISTINCT CASE');expect(sql).toContain('NBH_CDS_NEW.GLI_TB_THANHLY');expect(sql).not.toContain('2027-01-02');
    expect(binds.currentFrom.type).toBeDefined();expect(binds.currentFrom.val).toEqual(new Date(2026,11,31));expect(binds.previousFrom.val).toEqual(new Date(2026,11,28));expect(binds.exclusiveEnd.val).toEqual(new Date(2027,0,3));
    expect(sql).not.toContain('TEN_TB');expect(r.rows[0]?.services.mesh.current).toBeNull();
  });
  it('preserves identity, both periods, null/zero and distinct total/cohort terminations', () => {
    const row = mapAttackDefenseRow({ PHANVUNG_ID: 6, MA_DV: '237.301 ', TEN_DV: 'Unit', KHUVUC_ID: '0001', TEN_KV: 'Area', TEN_NVKT: 'Tech',
      TONG_HIEN_HUU: 100, TONG_PTM: 20, TONG_TL: 10, THANHLY_HIEN_HUU_TONG: 2,
      TONG_HIEN_HUU_TRUOC: 90, TONG_PTM_TRUOC: 0, TONG_TL_TRUOC: 5, THANHLY_HIEN_HUU_TONG_TRUOC: 1,
      HIEN_HUU_FIBER: 50, FIBER_PTM: 0, FIBER_TL: 4, THANHLY_HIEN_HUU_FIBER: 1 }, 3);
    expect(row).toMatchObject({ id: 3, partitionCode: '6', unitCode: '237.301', areaCode: '0001', technicalStaff: 'Tech', services: {
      all: { current: { existing: 100, developed: 20, terminated: 10, existingTerminated: 2 }, previous: { existing: 90, developed: 0, terminated: 5, existingTerminated: 1 } },
      fiber: { current: { existing: 50, developed: 0, terminated: 4, existingTerminated: 1 } },
    } });
    expect(row.services.mesh.current.existing).toBeNull();
  });
  it('keeps all cursor rows and treats a missing cursor as unavailable', async () => {
    executeProcedure.mockResolvedValueOnce({ outBinds: { P_RESULT: [{ KHUVUC_ID: 1 }, { KHUVUC_ID: 1 }] } });
    const response = await post({ fromDate: '2026-12-01', toDate: '2026-12-01' }).expect(200);
    expect(response.body.rows.map((row: { id: number }) => row.id)).toEqual([0, 1]);
    executeProcedure.mockResolvedValueOnce({ outBinds: {} });
    await post({ fromDate: '2026-12-01', toDate: '2026-12-01' }).expect(503);
  });
});
