import { describe, expect, it, vi } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { OracleService } from '../../database/oracle.service.js';
import { KpiService } from './kpi.service.js';
import { KpiV2ReportQueryDto } from './kpi-v2-group-query.dto.js';

describe('PSC and debt reports', () => {
  it('returns sparse L2_C3 amounts and cumulative values without substituting totals or scores', async () => {
    const executeQuery = vi.fn().mockResolvedValue([{ KPI: 'L2_C3', MA_DV: '237.701', TEN_DV: 'An Khê',
      BIEUDO: 'Tỷ lệ thu cước không nhân công', THANG: '202611', DATA_MONTH: '20261001',
      PHAT_SINH_TS: 1419947525, TRA_PS: 1110527716, TYLE_THANHTOAN: 78.21,
      TYLE_HOAN_THANH: 109.92, DIEM: 5, XEP_HANG: 5,
      LK_PHAT_SINH_TS: 13893482929, LK_TRA_PS: 6669221559, LK_TYLE_THANHTOAN: 48, LK_TYLE_HOAN_THANH: 67.47 }]);
    const report = await new KpiService({ executeQuery } as unknown as OracleService).v2Report('2026-11', 'debt');
    expect(report.operatingRows?.[0]).toMatchObject({ kpi: 'L2_C3', unitCode: '237.701', rank: 5,
      metrics: { PHAT_SINH_TS: 1419947525, TRA_PS: 1110527716, TONG_TRA: null, TONG_PHAT_SINH: null,
        TRA_TTC: null, LK_PHAT_SINH_TS: 13893482929, LK_TRA_PS: 6669221559, LK_DIEM: null } });
    expect(executeQuery.mock.calls[0]?.[1].reportMonth.val).toBe('202611');
  });
  it.each(['psc', 'debt'] as const)('accepts %s in DTO and reads available report months from THANG', async group => {
    expect(await validate(plainToInstance(KpiV2ReportQueryDto, { group, month: '2026-10' }))).toEqual([]);
    const executeQuery = vi.fn().mockResolvedValue([{ REPORT_MONTH: '202610' }]);
    const service = new KpiService({ executeQuery } as unknown as OracleService);
    expect(await service.v2Months(group)).toEqual({ months: ['202610'] });
    const [sql, binds] = executeQuery.mock.calls[0]!;
    expect(sql).toContain(group === 'psc' ? 'TONGHOP_KPI_PSC' : 'TONGHOP_KPI_THU_NO');
    expect(sql).toContain('TRIM(THANG) AS REPORT_MONTH');
    expect(sql).not.toContain('THANG_DULIEU');
    expect(binds.kpiPattern.val).toBe('_C3$');
  });

  it('maps PSC counts and rate without manufacturing revenue or plans', async () => {
    const executeQuery = vi.fn().mockResolvedValue([{ KPI: ' C4.1_C3 ', MA_DV: '237', TEN_DV: ' GLI ', BIEUDO: 'Fiber ngưng PSC', THANG: '202610', PSC_THANG_BC: 1000, PTM_THANG_BC: 0, THUC_TANG_THANG_BC: -5, TYLE_NGUNG_PSC_LK: .45, XEP_HANG: 0 }]);
    const report = await new KpiService({ executeQuery } as unknown as OracleService).v2Report('2026-10', 'psc');
    expect(report.rows).toEqual([]);
    expect(report.operatingRows?.[0]).toMatchObject({ kpi: 'C4.1_C3', unitName: 'GLI', month: '2026-10', rank: 0, metrics: { PSC_THANG_BC: 1000, PTM_THANG_BC: 0, THUC_TANG_THANG_BC: -5, TYLE_NGUNG_PSC_LK: .45, DIEM: null } });
    expect(executeQuery.mock.calls[0]?.[1].reportMonth.val).toBe('202610');
    expect(executeQuery.mock.calls[0]?.[0]).not.toContain('DOANH_THU');
  });

  it('keeps debt report month and T-1 data month distinct and preserves negative adjustments', async () => {
    const executeQuery = vi.fn().mockResolvedValue([{ KPI: 'I2_C3', MA_DV: '237.301', TEN_DV: ' An Khê ', THANG: '202610', DATA_MONTH: '20260901', PHAT_SINH_TS: -100, TONG_TRA: 1500, TYLE_THANHTOAN: 101.99, PHAT_SINH_TTC: 1000, TRA_TTC: 1000, TRA_PS: 500, LK_TONG_PHAT_SINH: 10000, LK_TONG_TRA: 9000, LK_CON_PHAITHU: 1000, LK_TYLE_THANHTOAN: 90, LK_TYLE_HOAN_THANH: 95, LK_DIEM: 4 }]);
    const report = await new KpiService({ executeQuery } as unknown as OracleService).v2Report('2026-10', 'debt');
    expect(report.operatingRows?.[0]).toMatchObject({ month: '2026-10', dataMonth: '202609', metrics: { PHAT_SINH_TS: -100, PHAT_SINH_TTC: 1000, TRA_TTC: 1000, TRA_PS: 500, TONG_TRA: 1500, TYLE_THANHTOAN: 101.99, LK_TONG_PHAT_SINH: 10000, LK_TONG_TRA: 9000, LK_CON_PHAITHU: 1000, LK_TYLE_THANHTOAN: 90, LK_TYLE_HOAN_THANH: 95, LK_DIEM: 4 } });
    const [sql, binds] = executeQuery.mock.calls[0]!;
    expect(sql).toContain('TRIM(THANG) = :reportMonth');
    expect(sql).not.toMatch(/THANG_DULIEU\)?\s*=/);
    expect(sql).toContain('ORDER BY NGAY_CN DESC NULLS LAST');
    expect(sql).not.toMatch(/\b(NO_TON|TONG_NO|TRA_TON|TRA_PHATSINH)\b/);
    expect(binds.reportMonth.val).toBe('202610');
  });

  it('binds hostile KPI/unit input in history and rejects unsupported groups', async () => {
    const executeQuery = vi.fn().mockResolvedValue([]);
    const service = new KpiService({ executeQuery } as unknown as OracleService);
    const kpi = "I2_C3' OR 1=1 --";
    const unitCode = "237' --";
    await service.v2OperatingTrend({ month: '2026-10', group: 'debt', kpi, unitCode });
    const [sql, binds] = executeQuery.mock.calls[0]!;
    expect(sql).not.toContain(kpi);
    expect(sql).not.toContain(unitCode);
    expect(sql).toContain('TRIM(THANG) BETWEEN :firstMonth AND :reportMonth');
    expect(binds.kpi.val).toBe(kpi);
    expect(binds.unitCode.val).toBe(unitCode);
    expect(binds.firstMonth.val).toBe('202601');
    await expect(service.v2OperatingTrend({ month: '2026-10', group: 'actual', kpi, unitCode })).rejects.toThrow('không hợp lệ');
    await expect(service.v2UnitTrend({ month: '2026-10', group: 'psc', kpi, unitCode })).rejects.toThrow('v2-operating-trend');
    expect(await validate(plainToInstance(KpiV2ReportQueryDto, { group: 'malicious-table', month: '2026-10' }))).not.toEqual([]);
  });
});
