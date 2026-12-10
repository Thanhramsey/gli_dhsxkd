import type { KpiV2OperatingRow } from '../types/kpi'

export type OperatingField = { key: string; title: string; unit: 'count' | 'money' | 'percent' | 'point' }
export const operatingFields: Record<'psc' | 'debt', OperatingField[]> = {
  psc: [
    { key: 'PSC_THANG_BC', title: 'PSC tháng', unit: 'count' },
    { key: 'PTM_THANG_BC', title: 'PTM tháng', unit: 'count' },
    { key: 'THUC_TANG_THANG_BC', title: 'Thực tăng so tháng trước', unit: 'count' },
    { key: 'PSC_LUY_KE', title: 'PSC lũy kế', unit: 'count' },
    { key: 'PTM_LUY_KE', title: 'PTM lũy kế', unit: 'count' },
    { key: 'TB_THUC_TANG_LK', title: 'Thực tăng lũy kế', unit: 'count' },
    { key: 'NGUNG_PSC_LUY_KE', title: 'Ngưng PSC lũy kế', unit: 'count' },
    { key: 'TYLE_NGUNG_PSC_LK', title: 'Tỷ lệ ngưng PSC lũy kế', unit: 'percent' },
    { key: 'DIEM', title: 'Điểm', unit: 'point' },
  ],
  debt: [
    { key: 'PHAT_SINH_TTC', title: 'Phát sinh trả trước', unit: 'money' },
    { key: 'PHAT_SINH_TS', title: 'Phát sinh trả sau', unit: 'money' },
    { key: 'TONG_PHAT_SINH', title: 'Tổng phát sinh', unit: 'money' },
    { key: 'TRA_TTC', title: 'Đã thu trả trước', unit: 'money' },
    { key: 'TRA_PS', title: 'Đã thu trả sau', unit: 'money' },
    { key: 'TONG_TRA', title: 'Tổng đã thu', unit: 'money' },
    { key: 'CON_PHAITHU', title: 'Còn phải thu', unit: 'money' },
    { key: 'TYLE_THANHTOAN', title: 'Tỷ lệ thanh toán', unit: 'percent' },
    { key: 'TYLE_HOAN_THANH', title: 'Tỷ lệ hoàn thành', unit: 'percent' },
    { key: 'DIEM', title: 'Điểm', unit: 'point' },
  ],
}

export const operatingRankColors = { top: '#1674c6', achieved: '#20984f', warning: '#d18a22', bottom: '#d5424b', noPlan: '#8193a3' }
export const operatingQuickMetrics = {
  psc: [
    { key: 'TYLE_NGUNG_PSC_LK', title: 'Tỷ lệ ngưng PSC', icon: 'mdi-percent-outline' },
    { key: 'PSC_THANG_BC', title: 'Thuê bao PSC', icon: 'mdi-account-group-outline' },
    { key: 'THUC_TANG_THANG_BC', title: 'Thực tăng', icon: 'mdi-trending-up' },
  ],
  debt: [
    { key: 'TYLE_THANHTOAN', title: 'Tỷ lệ thanh toán', icon: 'mdi-percent-outline' },
    { key: 'TONG_TRA', title: 'Số đã thu', icon: 'mdi-cash-check' },
    { key: 'TYLE_HOAN_THANH', title: 'Tỷ lệ hoàn thành', icon: 'mdi-check-circle-outline' },
  ],
}
export const operatingDefaultMetric = (group: 'psc' | 'debt') => operatingQuickMetrics[group][0]!.key
// L2 reports the non-manual collection KPI, not the overall debt balance from I2.
export const isNonManualDebt = (kpi: string) => kpi.trim().toUpperCase() === 'L2_C3'
export const debtPaidKey = (kpi: string) => isNonManualDebt(kpi) ? 'TRA_PS' : 'TONG_TRA'
export const debtPaidTitle = (kpi: string) => isNonManualDebt(kpi) ? 'Đã thu trả sau' : 'Số đã thu'
export const debtQuickMetrics = (kpi: string) => operatingQuickMetrics.debt.map(field => field.key === 'TONG_TRA'
  ? { ...field, key: debtPaidKey(kpi), title: debtPaidTitle(kpi) } : field)
export function debtFields(kpi: string): OperatingField[] {
  if (!isNonManualDebt(kpi)) return operatingFields.debt
  return operatingFields.debt.filter(field => ['PHAT_SINH_TS', 'TRA_PS', 'TYLE_THANHTOAN', 'TYLE_HOAN_THANH', 'DIEM'].includes(field.key))
}
export function operatingMetricRanks(rows: KpiV2OperatingRow[], key: string): Map<string, number> {
  const values = rows.filter(row => row.metrics[key] != null)
    .sort((a, b) => key === 'TYLE_NGUNG_PSC_LK' ? a.metrics[key]! - b.metrics[key]! : b.metrics[key]! - a.metrics[key]!)
  const ranks = new Map<string, number>()
  let rank = 0
  values.forEach((row, index) => {
    if (index === 0 || row.metrics[key] !== values[index - 1]!.metrics[key]) rank = index + 1
    ranks.set(row.unitCode, rank)
  })
  return ranks
}
export type OperatingPeriod = 'monthly' | 'cumulative'
export function operatingRowsForPeriod(rows: KpiV2OperatingRow[], group: 'psc' | 'debt', period: OperatingPeriod): KpiV2OperatingRow[] {
  if (group !== 'debt') return rows
  const displayed = rows.map(row => {
    const metrics = { ...row.metrics }
    if (period === 'cumulative') {
      for (const field of operatingFields.debt) metrics[field.key] = row.metrics[`LK_${field.key}`] ?? null
    } else {
      metrics.CON_PHAITHU = metrics.TONG_PHAT_SINH == null || metrics.TONG_TRA == null ? null : metrics.TONG_PHAT_SINH - metrics.TONG_TRA
    }
    return { ...row, metrics }
  })
  // The source has no cumulative rank; label this as a rank by cumulative payment rate.
  if (period === 'cumulative') {
    for (const kpi of new Set(displayed.map(row => row.kpi))) {
      const ranks = operatingMetricRanks(displayed.filter(row => row.kpi === kpi && row.unitCode !== '237'), 'TYLE_THANHTOAN')
      for (const row of displayed.filter(row => row.kpi === kpi)) row.rank = row.unitCode === '237' ? null : ranks.get(row.unitCode) ?? null
    }
  }
  return displayed
}
export function operatingPreviousMonth(month: string): string {
  const [year, value] = month.split('-').map(Number)
  return value === 1 ? `${year! - 1}-12` : `${year}-${String(value! - 1).padStart(2, '0')}`
}
export function operatingMonthlyChange(current: KpiV2OperatingRow | undefined, previous: KpiV2OperatingRow | undefined, group: 'psc' | 'debt'): number | null {
  if (group === 'psc') return current?.metrics.THUC_TANG_THANG_BC ?? null
  if (!current || !previous || current.kpi !== previous.kpi || current.unitCode !== previous.unitCode || previous.month !== operatingPreviousMonth(current.month)) return null
  const key = debtPaidKey(current.kpi)
  const value = current.metrics[key]
  const before = previous.metrics[key]
  return value == null || before == null ? null : value - before
}
export function operatingMetricKey(group: 'psc' | 'debt', key: string, period: OperatingPeriod): string {
  if (group !== 'psc' || period !== 'cumulative') return key
  return ({ PSC_THANG_BC: 'PSC_LUY_KE', PTM_THANG_BC: 'PTM_LUY_KE', THUC_TANG_THANG_BC: 'TB_THUC_TANG_LK' } as Record<string, string>)[key] ?? key
}
export function operatingRankColor(row: KpiV2OperatingRow, rows: KpiV2OperatingRow[], group: 'psc' | 'debt') {
  if (row.rank == null || row.rank <= 0) return operatingRankColors.noPlan
  const ranked = rows.filter(item => item.kpi === row.kpi && item.unitCode !== '237' && item.rank != null && item.rank > 0).sort((a, b) => a.rank! - b.rank!)
  if (row.rank <= 3) return operatingRankColors.top
  const bottomRank = ranked.length > 3 ? ranked[Math.max(3, ranked.length - 3)]?.rank : null
  if (bottomRank != null && row.rank >= bottomRank) return operatingRankColors.bottom
  if (group === 'psc') return operatingRankColors.achieved
  const completion = row.metrics.TYLE_HOAN_THANH
  return completion == null ? operatingRankColors.noPlan : completion >= 100 ? operatingRankColors.achieved : operatingRankColors.warning
}
export function formatOperating(value: number | null | undefined, unit: OperatingField['unit']) {
  if (value == null) return '—'
  const formatted = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: unit === 'count' ? 0 : 2 }).format(unit === 'money' ? value / 1_000_000 : value)
  return unit === 'percent' ? `${formatted}%` : formatted
}
export const operatingUnitLabel = (field: OperatingField) => field.unit === 'money' ? 'triệu đồng' : field.unit === 'percent' ? '%' : field.unit === 'count' ? 'thuê bao' : 'điểm'
export function debtRecoverySlices(row: KpiV2OperatingRow | undefined) {
  const total = row?.metrics.TONG_PHAT_SINH
  const paid = row?.metrics.TONG_TRA
  if (total == null || paid == null || total <= 0 || paid < 0) return []
  return [
    { name: 'Đã thu', value: paid, color: '#16a6a0' },
    { name: 'Chưa thu', value: Math.max(total - paid, 0), color: '#e5a02b' },
  ].filter(item => item.value > 0)
}
export function debtCollectionGroups(row: KpiV2OperatingRow | undefined) {
  const groups = [
    { name: 'Trả trước', debtKey: 'PHAT_SINH_TTC', paidKey: 'TRA_TTC' },
    { name: 'Trả sau', debtKey: 'PHAT_SINH_TS', paidKey: 'TRA_PS' },
  ]
  return groups.filter(item => !row || !isNonManualDebt(row.kpi) || item.debtKey === 'PHAT_SINH_TS').map(item => {
    const debt = row?.metrics[item.debtKey] ?? null
    const paid = row?.metrics[item.paidKey] ?? null
    return { name: item.name, debt, paid, rate: debt != null && debt > 0 && paid != null ? paid / debt * 100 : null }
  })
}
