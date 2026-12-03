import { describe, expect, it, vi } from 'vitest';
import type { OracleService } from '../../database/oracle.service.js';
import { KpiService } from './kpi.service.js';

const revenueKpi = 'F3.4_C3_PTM';
const subscriberKpi = 'DIDONG_PTM_C3';
function fixture(missingPrevious = false) {
  const executeQuery = vi.fn(async (sql: string, binds?: Record<string, { val: string }>) => {
    if (sql.includes('FROM v_donvi_diaban')) return [
      { UNIT_GROUP: 'VNPT', UNIT_CODE: '237.702', AREA_ID: '2', AREA_NAME: 'An Nhơn' },
      { UNIT_GROUP: 'VNPT', UNIT_CODE: '237.711', AREA_ID: '11', AREA_NAME: 'Quy Nhơn' },
    ];
    if (sql.includes('GLI_TH_CHITIEUGB')) return [{ REPORT_MONTH: '202601' }];
    const month = binds?.reportMonth?.val;
    const current = month === '202601';
    if (!current && missingPrevious) return [];
    if (binds?.kpi?.val === subscriberKpi) return [{
      KPI: subscriberKpi, MA_DV: '237.711', TEN_DV: 'VNPT Quy Nhơn',
      SL_NAM_NAY: current ? 30 : 20, SL_NAM_TRUOC: 999, TANG_GIAM: -969,
    }];
    if (binds?.kpi?.val === revenueKpi) return [
      { KPI: revenueKpi, MA_DV: '237', TEN_DV: 'GLI', DOANH_THU: current ? 100 : 80, KE_HOACH_THANG: 120 },
      { KPI: revenueKpi, MA_DV: '237.702', TEN_DV: 'VNPT Quy Nhơn', BIEUDO: 'Doanh thu PTM Di động',
        DOANH_THU: current ? 100.01 : 80.01, KE_HOACH_THANG: 120, DOANH_THU_LK: 500,
        KE_HOACH_LK_THANG: 600, KE_HOACH_LK_NAM: 1200, CON_LAI_NAM: 700,
        XEP_HANG: 3, XEP_HANG_LK_THANG: 4, XEP_HANG_LK_NAM: 5, TANG_GIAM: 999 },
    ];
    return [];
  });
  const executeProcedure = vi.fn().mockResolvedValue({ outBinds: { RSOUT: [] } });
  return { service: new KpiService({ executeQuery, executeProcedure } as unknown as OracleService), executeQuery, executeProcedure };
}

describe('mobile PTM in v2', () => {
  it.each(['area', 'vnpt', 'ttvt'] as const)('merges the two bound table sources for scope %s', async scope => {
    const { service, executeQuery } = fixture();
    const report = await service.v2Report('2026-01', 'ptm', scope);
    if (!('subscriberRows' in report) || !('ptmUnitContributions' in report)) throw new Error('Missing PTM response');
    if (scope === 'ttvt') {
      expect(report.rows).toEqual([]);
      expect(report.subscriberRows).toEqual([]);
      expect(executeQuery.mock.calls.some(([, binds]) => binds?.kpi)).toBe(false);
      return;
    }
    expect(report.rows).toEqual([
      expect.objectContaining({ kpi: revenueKpi, unitCode: '237', monthlyRevenue: 100, monthlyChange: 20 }),
      expect.objectContaining({ kpi: revenueKpi, unitCode: '11', unitName: 'Quy Nhơn', monthlyRevenue: 100.01,
        monthlyChange: 20, rank: 3, cumulativeRank: 4, annualRank: 5, remainingAnnual: 700 }),
    ]);
    expect(report.subscriberRows).toEqual([
      expect.objectContaining({ kpi: subscriberKpi, unitCode: '237', monthlyCount: 30, previousCount: 20, change: 10,
        cumulativeCount: null, monthlyPlan: null, annualPlan: null }),
      expect.objectContaining({ kpi: subscriberKpi, unitCode: '11', monthlyCount: 30, previousCount: 20, change: 10 }),
    ]);
    expect(report.ptmUnitContributions).toContainEqual({ unitGroup: 'VNPT', monthlyRevenue: 100 });
    expect(executeQuery).toHaveBeenCalledWith(expect.stringContaining('WHERE TRIM(KPI) = :kpi AND TRIM(THANG) = :reportMonth'),
      expect.objectContaining({ kpi: expect.objectContaining({ val: subscriberKpi }), reportMonth: expect.objectContaining({ val: '202512' }) }));
  });

  it('keeps missing previous data unknown rather than using the same-month-last-year delta', async () => {
    const { service } = fixture(true);
    const report = await service.v2Report('2026-01', 'ptm');
    expect(report.rows.every(row => row.monthlyChange === null)).toBe(true);
    if (!('subscriberRows' in report)) throw new Error('Missing subscribers');
    expect(report.subscriberRows?.every(row => row.previousCount === null && row.change === null)).toBe(true);
  });

  it('loads mobile monthly history from tables with the same territory mapping', async () => {
    const { service, executeProcedure } = fixture();
    const trend = await service.v2UnitTrend({ month: '2026-02', group: 'ptm', unitScope: 'vnpt', kpi: revenueKpi, unitCode: '11' });
    expect(trend.rows).toEqual([
      expect.objectContaining({ month: '2026-01', monthlyRevenue: 100.01, monthlyChange: 20, annualPlan: 1200 }),
      expect.objectContaining({ month: '2026-02', monthlyRevenue: 80.01, monthlyChange: -20 }),
    ]);
    expect(executeProcedure).not.toHaveBeenCalled();
  });

  it('rejects unresolvable mobile territories instead of putting them on the wrong region', async () => {
    const { service, executeQuery } = fixture();
    executeQuery.mockImplementation(async sql => sql.includes('FROM v_donvi_diaban') ? [] : [
      { KPI: revenueKpi, MA_DV: '237.702', TEN_DV: 'VNPT Quy Nhơn' },
    ]);
    await expect(service.v2Report('2026-01', 'ptm')).rejects.toThrow('Không xác định được địa bàn di động');
  });
});
