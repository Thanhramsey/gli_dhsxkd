import { describe, expect, it } from 'vitest';
import { debtCollectionGroups, debtRecoverySlices, operatingRowsForPeriod } from '../../frontend/src/utils/kpi-operating';
import type { KpiV2OperatingRow } from '../../frontend/src/types/kpi';

const row: KpiV2OperatingRow = {
  kpi: 'I2_C3', month: '2026-10', dataMonth: '202609', unitCode: '237.301', unitName: 'An Khê', chartName: 'Tỷ lệ thu nợ', rank: 7,
  metrics: { TONG_PHAT_SINH: 300, PHAT_SINH_TTC: 100, PHAT_SINH_TS: 200, TRA_TTC: 100, TRA_PS: 180,
    TONG_TRA: 280, TYLE_THANHTOAN: 93.33, TYLE_HOAN_THANH: 95, DIEM: 4,
    LK_TONG_PHAT_SINH: 3000, LK_PHAT_SINH_TTC: 1000, LK_PHAT_SINH_TS: 2000, LK_TRA_TTC: 1000,
    LK_TRA_PS: 1900, LK_TONG_TRA: 2900, LK_CON_PHAITHU: 100, LK_TYLE_THANHTOAN: 96.67, LK_TYLE_HOAN_THANH: 98, LK_DIEM: 4.5 },
};
describe('new debt monthly/cumulative presentation', () => {
  it('splits prepaid and postpaid without reusing the old debt buckets', () => {
    const monthly = operatingRowsForPeriod([row], 'debt', 'monthly')[0]!;
    expect(monthly.rank).toBe(7);
    expect(monthly.metrics.CON_PHAITHU).toBe(20);
    expect(debtCollectionGroups(monthly)).toEqual([
      { name: 'Trả trước', debt: 100, paid: 100, rate: 100 },
      { name: 'Trả sau', debt: 200, paid: 180, rate: 90 },
    ]);
    expect(debtRecoverySlices(monthly).map(item => item.value)).toEqual([280, 20]);
    expect(row.metrics.CON_PHAITHU).toBeUndefined();
  });
  it('switches charts, table, assessment and remaining balance to the exact LK fields', () => {
    const cumulative = operatingRowsForPeriod([row], 'debt', 'cumulative')[0]!;
    expect(cumulative.metrics).toMatchObject({ TONG_PHAT_SINH: 3000, TONG_TRA: 2900, CON_PHAITHU: 100,
      TYLE_THANHTOAN: 96.67, TYLE_HOAN_THANH: 98, DIEM: 4.5 });
    expect(debtCollectionGroups(cumulative)).toEqual([
      { name: 'Trả trước', debt: 1000, paid: 1000, rate: 100 },
      { name: 'Trả sau', debt: 2000, paid: 1900, rate: 95 },
    ]);
    expect(debtRecoverySlices(cumulative).map(item => item.value)).toEqual([2900, 100]);
    expect(row.metrics.TONG_TRA).toBe(280);
  });
  it('does not substitute monthly amounts for missing cumulative fields', () => {
    const cumulative = operatingRowsForPeriod([{ ...row, metrics: { TONG_TRA: 50 } }], 'debt', 'cumulative')[0]!;
    expect(cumulative.metrics.TONG_TRA).toBeNull();
    expect(cumulative.metrics.CON_PHAITHU).toBeNull();
    expect(debtRecoverySlices(cumulative)).toEqual([]);
  });
  it('keeps overcollection and missing values distinct from zero', () => {
    const monthly = operatingRowsForPeriod([{ ...row, metrics: { TONG_PHAT_SINH: 100, TONG_TRA: 120 } }], 'debt', 'monthly')[0]!;
    expect(monthly.metrics.CON_PHAITHU).toBe(-20);
    expect(debtRecoverySlices(monthly).map(item => item.value)).toEqual([120]);
    expect(operatingRowsForPeriod([{ ...row, metrics: {} }], 'debt', 'monthly')[0]?.metrics.CON_PHAITHU).toBeNull();
  });
  it('ranks cumulative rates within each KPI and excludes province, while leaving PSC untouched', () => {
    const records = [row, { ...row, unitCode: '237.302', metrics: { ...row.metrics, LK_TYLE_THANHTOAN: 99 } },
      { ...row, unitCode: '237', metrics: { ...row.metrics, LK_TYLE_THANHTOAN: 100 } }];
    expect(operatingRowsForPeriod(records, 'debt', 'cumulative').map(item => item.rank)).toEqual([2, 1, null]);
    expect(operatingRowsForPeriod(records, 'psc', 'cumulative')).toBe(records);
  });
});
