import type { BscUnit } from '../types/bsc'

export const bscNumber = (value: number | null | undefined) => value == null ? '—' : new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 }).format(value)
export const bscGroupLabel = (group: string) => group === 'OTHER' ? 'Khối khác' : group
export const bscAreaKey = (name: string) => name.replace(/^(?:VNPT|TTVT|Trung tâm Viễn thông)\s+/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim().replace(/\s+/g, ' ')
export function bscRankColor(unit: BscUnit, all: BscUnit[]) {
  if (unit.rank == null) return '#8193a3'
  if (unit.rank <= 3) return '#1674c6'
  const ranked = all.filter(row => row.rank != null)
  const bottom = ranked.length > 3 ? ranked[Math.max(3, ranked.length - 3)]?.rank : null
  return bottom != null && unit.rank >= bottom ? '#d5424b' : '#20984f'
}
