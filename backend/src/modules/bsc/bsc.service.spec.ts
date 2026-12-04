import { describe, expect, it, vi } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { OracleService } from '../../database/oracle.service.js';
import { BscService } from './bsc.service.js';
import { BscMonthDto } from './bsc.controller.js';

describe('BSC collective report', () => {
  it('lists the full directory including departments without manufacturing score rows', async () => {
    const executeQuery = vi.fn().mockResolvedValueOnce([
      { UNIT_CODE: '237.301', UNIT_NAME: 'TTVT An Khê', UNIT_GROUP: 'TTVT' },
      { UNIT_CODE: '237.701', UNIT_NAME: 'VNPT An Khê', UNIT_GROUP: 'VNPT' },
      { UNIT_CODE: '237.106', UNIT_NAME: 'Phòng Kế toán - Kế hoạch', UNIT_GROUP: 'KQL' },
      { UNIT_CODE: '237.601', UNIT_NAME: 'TTCSKH', UNIT_GROUP: 'TTCSKH' },
      { UNIT_CODE: '237.601', UNIT_NAME: 'TTCSKH', UNIT_GROUP: 'TTCSKH' },
    ]).mockResolvedValueOnce([]);
    const service = new BscService({ executeQuery } as unknown as OracleService);
    const catalog = await service.units();
    expect(catalog.units).toHaveLength(4);
    expect(catalog.units.find(unit => unit.code === '237.106')).toEqual({ code: '237.106', name: 'Phòng Kế toán - Kế hoạch', group: 'OTHER' });
    expect(catalog.units.every(unit => !('score' in unit) && !('rank' in unit))).toBe(true);
    expect(executeQuery.mock.calls[0]?.[0]).toContain("NOT IN ('TOANTINH', 'KXD')");
    expect((await service.report('2026-10')).units).toEqual([]);
  });
  it('sums source weighted scores once across dynamic units/KPIs, with shared competition ranks', async () => {
    const raw = [
      { MA_DV: '237.301', TEN_DV: 'TTVT An Khê', MA_KPI: 'F2.1', TRONG_SO: .1, DIEM_DAT_DUOC: 3, DIEM_BSC: .1, TY_LE_THUC_HIEN: '65.53%' },
      { MA_DV: '237.301', TEN_DV: 'TTVT An Khê', MA_KPI: 'NEW', TRONG_SO: .2, DIEM_BSC: .2, TY_LE_THUC_HIEN: '100,5%', NGAY_CAP_NHAT: new Date('2026-10-01T00:00:00Z') },
      { MA_DV: '237.701', TEN_DV: 'VNPT An Khê', MA_KPI: 'F2.1', TRONG_SO: .07, DIEM_BSC: .3 },
      { MA_DV: 'OTHER', TEN_DV: 'Phòng kế hoạch', MA_KPI: 'OTHER_KPI', DIEM_BSC: .25 },
      { MA_DV: 'ZERO', TEN_DV: 'Trung tâm khác', MA_KPI: 'K', DIEM_BSC: 0 },
      { MA_DV: 'MISSING', TEN_DV: 'Đơn vị mới', MA_KPI: 'K', DIEM_BSC: null },
    ];
    const executeQuery = vi.fn().mockResolvedValue(raw);
    const report = await new BscService({ executeQuery } as unknown as OracleService).report('2026-10');
    expect(report.units.map(unit => [unit.score, unit.rank])).toEqual([[.3, 1], [.3, 1], [.25, 3], [0, 4], [null, null]]);
    expect(report.units.find(unit => unit.code === '237.301')).toMatchObject({ score: .3, count: 2, weight: .3, group: 'TTVT' });
    expect(report.units.find(unit => unit.code === '237.701')).toMatchObject({ group: 'VNPT', score: .3 });
    expect(report.units.find(unit => unit.code === 'OTHER')).toMatchObject({ group: 'OTHER', rank: 3 });
    expect(report.rows.map(row => row.rate).slice(0, 2)).toEqual([65.53, 100.5]);
    expect(report.updatedAt).toBe('2026-10-01T00:00:00.000Z');
    const [sql, binds] = executeQuery.mock.calls[0]!;
    expect(sql).toContain('NGAY_CAP_NHAT DESC NULLS LAST');
    expect(sql).toContain('TRIM(KPI_DB)');
    expect(sql).not.toContain('202610');
    expect(binds.month.val).toBe('202610');
  });
  it('returns no invented units or zero totals for an empty month and reads available months', async () => {
    const executeQuery = vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{ MONTH: '202610' }]);
    const service = new BscService({ executeQuery } as unknown as OracleService);
    expect(await service.report('2026-09')).toEqual({ month: '2026-09', rows: [], units: [], updatedAt: null });
    expect(await service.months()).toEqual({ months: ['202610'] });
  });
  it('rejects invalid or injected month values at the controller boundary', async () => {
    expect(await validate(plainToInstance(BscMonthDto, { month: '2026-10' }))).toEqual([]);
    for (const month of ['2026-13', "2026-10' OR 1=1", '', undefined]) {
      expect((await validate(plainToInstance(BscMonthDto, { month }))).length).toBeGreaterThan(0);
    }
  });
});
