import type { BusinessCnttRow, BusinessCnttSummary, CnttDimension, CnttMoneyKey } from '../types/business-cntt'
import { huuNumber, huuSum } from './huu-tuyen'

export function cnttMoneyScale(values: Array<number | null | undefined>) {
  const max = values.reduce<number>((largest, value) => value != null && Number.isFinite(value) ? Math.max(largest, Math.abs(value)) : largest, 0)
  return max >= 1_000_000_000 ? { divisor: 1_000_000_000, unit: 'tỷ đồng', shortUnit: 'tỷ' }
    : max >= 1_000_000 ? { divisor: 1_000_000, unit: 'triệu đồng', shortUnit: 'triệu' }
      : { divisor: 1, unit: 'đồng', shortUnit: 'đồng' }
}
export function cnttMoney(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return { amount: '—', unit: '', shortUnit: '', text: '—' }
  const scale = cnttMoneyScale([value]), amount = huuNumber(value / scale.divisor)
  return { amount, unit: scale.unit, shortUnit: scale.shortUnit, text: `${amount} ${scale.unit}` }
}

export function cnttOtherRevenue(row: BusinessCnttRow): number | null {
  const values = [row.revenue, row.groupARevenue, row.groupBRevenue, row.groupCRevenue]
  if (values.some(value => value == null || !Number.isFinite(value))) return null
  const remainder = Math.round((row.revenue! - row.groupARevenue! - row.groupBRevenue! - row.groupCRevenue!) * 100) / 100
  // Missing source values and overallocated groups are not unclassified revenue.
  return remainder >= 0 ? remainder : null
}
export const cnttRevenueValue = (row: BusinessCnttRow, key: CnttMoneyKey): number | null => key === 'otherRevenue' ? cnttOtherRevenue(row) : row[key]
export const cnttMoneyKeys: CnttMoneyKey[] = ['revenue', 'prepaidRevenue', 'equipmentRevenue', 'groupARevenue', 'groupBRevenue', 'groupCRevenue', 'otherRevenue']
export const cnttDate = (value: string | null) => value ? value.split('-').reverse().join('/') : '—'
export function cnttKey(row: BusinessCnttRow, dimension: CnttDimension) {
  if (dimension === 'service') return row.service
  const unit = row.unitCode || row.unitName
  if (dimension === 'unit') return unit
  if (dimension === 'team') return JSON.stringify([unit, row.teamName])
  return JSON.stringify([unit, row.employeeCode, row.employeeCode ? '' : row.employeeName, row.teamName])
}
export function cnttSummaries(rows: BusinessCnttRow[], dimension: CnttDimension): BusinessCnttSummary[] {
  const groups = new Map<string, BusinessCnttRow[]>()
  for (const row of rows) {
    const key = cnttKey(row, dimension)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(row)
  }
  return [...groups].map(([key, items]) => {
    const first = items[0]!
    const name = dimension === 'unit' ? first.unitName : dimension === 'team' ? first.teamName : dimension === 'employee' ? first.employeeName : first.service
    const amounts = Object.fromEntries(cnttMoneyKeys.map(field => [field, huuSum(items.map(row => cnttRevenueValue(row, field)))])) as Record<CnttMoneyKey, number | null>
    return { key, name: name || 'Chưa xác định', count: items.length, unitName: first.unitName, employeeCode: first.employeeCode, ...amounts }
  }).sort((a, b) => (b.revenue ?? -Infinity) - (a.revenue ?? -Infinity) || a.name.localeCompare(b.name, 'vi'))
}

// Stable across filters: unlike array-position palettes, a service never changes colour when reordered.
export function cnttServiceColor(service: string) {
  const palette = ['#1674c6', '#12a6a3', '#8b61cf', '#e99a28', '#e05b65', '#209653', '#4169a5', '#a55f9a']
  let hash = 0
  for (const char of service.trim().toLowerCase()) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0
  return palette[(hash >>> 0) % palette.length]!
}
