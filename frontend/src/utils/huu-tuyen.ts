import type { HuuTuyenRow, HuuTuyenSummary } from '../types/huu-tuyen'

export const huuNumber = (value: number | null | undefined) => value == null ? '—' : new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value)
export const huuService = (value: string) => ({ fiber: 'Fiber', mytv: 'MyTV', mesh: 'Mesh', cam: 'Camera', co_dinh: 'Cố định', tsl: 'TSL' })[value.toLowerCase()] ?? (value || 'Chưa xác định')
export const huuRate = (actual: number | null, target: number | null) => actual != null && target != null && target > 0 ? actual / target * 100 : null
export function huuRangeError(from: string, to: string): string {
  for (const value of [from, to]) {
    if (!/^20\d{2}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) return 'Vui lòng chọn ngày báo cáo hợp lệ.'
  }
  if (from > to) return 'Từ ngày không được lớn hơn đến ngày.'
  return from.slice(0, 7) !== to.slice(0, 7) ? 'Chỉ được lấy dữ liệu trong cùng một tháng. Vui lòng chọn lại đến ngày.' : ''
}
export function huuSum(values: Array<number | null>): number | null {
  return values.length && values.every(value => value != null) ? Math.round(values.reduce<number>((sum, value) => sum + value!, 0) * 100) / 100 : null
}

export function huuMapBands(values: Array<number | null>) {
  const known = values.filter((value): value is number => value != null && Number.isFinite(value)).sort((a, b) => a - b)
  if (!known.length) return []
  const colors = ['#d8524f', '#e5a62a', '#39a66d', '#18a8bc', '#1674c6']
  // Quantiles spread visible regions across the scale; equal values always keep the same color.
  const bounds = [...new Set(Array.from({ length: 5 }, (_, i) => known[Math.ceil(known.length * (i + 1) / 5) - 1]!))]
  return bounds.map((max, index) => ({
    max, min: index ? bounds[index - 1]! : null,
    color: colors[bounds.length === 1 ? 2 : Math.round(index * 4 / (bounds.length - 1))]!,
  }))
}
export function huuSummaries(rows: HuuTuyenRow[], dimension: 'unit' | 'territory' | 'employee' | 'service', comparePlan = true): HuuTuyenSummary[] {
  const groups = new Map<string, { name: string; rows: HuuTuyenRow[] }>()
  for (const row of rows) {
    const key = dimension === 'unit' ? row.unitCode : dimension === 'territory' ? row.territoryCode
      : dimension === 'employee' ? JSON.stringify([row.unitCode, row.employeeCode, row.employeeCode ? '' : row.employeeName]) : row.service
    const name = dimension === 'unit' ? row.unitName : dimension === 'territory' ? row.territoryName
      : dimension === 'employee' ? row.employeeName : huuService(row.service)
    if (!groups.has(key)) groups.set(key, { name: name || 'Chưa xác định', rows: [] })
    groups.get(key)!.rows.push(row)
  }
  return [...groups].map(([key, group]) => {
    const plans = new Map<string, { quantity: Set<number | null>; revenue: Set<number | null> }>()
    for (const row of group.rows) {
      const planKey = JSON.stringify([row.unitCode, row.service])
      if (!plans.has(planKey)) plans.set(planKey, { quantity: new Set(), revenue: new Set() })
      plans.get(planKey)!.quantity.add(row.quantityPlan)
      plans.get(planKey)!.revenue.add(row.revenuePlan)
    }
    const entries = [...plans.values()]
    const enabled = comparePlan && (dimension === 'unit' || dimension === 'service')
    return { key, name: group.name, count: group.rows.length, charge: huuSum(group.rows.map(row => row.charge)),
      quantityPlan: enabled ? huuSum(entries.map(plan => plan.quantity.size === 1 ? [...plan.quantity][0]! : null)) : null,
      revenuePlan: enabled ? huuSum(entries.map(plan => plan.revenue.size === 1 ? [...plan.revenue][0]! : null)) : null,
      planConflict: entries.some(plan => plan.quantity.size > 1 || plan.revenue.size > 1),
    }
  }).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi'))
}
