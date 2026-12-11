import type { HrColumn, HrSummary, HrValue } from '../types/hr'

const nf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
export const hrNumber = (value: number | null | undefined) => value == null ? '—' : nf.format(value)
export const hrCategory = (value: string) => ({ DAT: 'Đạt', KHONG_DAT: 'Không đạt' }[value] ?? value)
export function hrDateKey(value: number | null): string | null {
  if (value == null || !/^\d{8}$/.test(String(value))) return null
  const text = String(value), year = Number(text.slice(0, 4)), month = Number(text.slice(4, 6)), day = Number(text.slice(6))
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? `${text.slice(6)}/${text.slice(4, 6)}/${text.slice(0, 4)}` : null
}
export function hrFormat(value: HrValue | undefined, column: HrColumn) {
  if (value == null || value === '') return '—'
  if (column.key === 'category') return hrCategory(String(value))
  if (column.format === 'date') { const text = String(value); return /^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text.slice(8)}/${text.slice(5, 7)}/${text.slice(0, 4)}` : text }
  if (column.key === 'recordMonth') { const text = String(value); return /^\d{6}$/.test(text) ? `${text.slice(4)}/${text.slice(0, 4)}` : text }
  return typeof value === 'number' ? hrNumber(value) : String(value)
}
export function hrTotals(rows: HrSummary[]) {
  const total = rows.reduce((sum, row) => sum + (row.total ?? 0), 0)
  const done = rows.reduce((sum, row) => sum + (row.done ?? 0), 0)
  const pending = rows.reduce((sum, row) => sum + (row.pending ?? 0), 0)
  const category = (value: string) => rows.filter(row => row.category === value).reduce((sum, row) => sum + (row.total ?? 0), 0)
  return { total, done, pending, rate: total > 0 ? done / total * 100 : null,
    newHires: category('Tuyển dụng mới'), transfers: category('Điều động đến'), passed: category('DAT'), failed: category('KHONG_DAT'),
    units: new Set(rows.map(row => row.unit)).size }
}
