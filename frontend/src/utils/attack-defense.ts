import type { AdCounts, AdMetrics, AdRow, AdService, AdStatus, AdSummary } from '../types/attack-defense'
import { huuNumber, huuSum } from './huu-tuyen'

export const adServices: Array<{ value: AdService; title: string; code: string }> = [
  { value: 'all', title: 'Tất cả dịch vụ', code: 'ALL' }, { value: 'fixed', title: 'Cố định', code: 'CO_DINH' },
  { value: 'fiber', title: 'Fiber', code: 'FIBER' }, { value: 'mytv', title: 'MyTV', code: 'MYTV' },
  { value: 'tsl', title: 'TSL', code: 'TSL' }, { value: 'mesh', title: 'Mesh', code: 'MESH' }, { value: 'camera', title: 'Camera', code: 'CAMERA' },
]
export const adStatuses: Record<AdStatus, { title: string; color: string; action: string; icon: string }> = {
  good: { title: 'Tốt cả hai', color: '#1b9853', action: 'Duy trì phát triển mới và chăm sóc tập thuê bao hiện hữu; chia sẻ cách làm hiệu quả.', icon: 'mdi-check-circle-outline' },
  grow: { title: 'Cần tăng PTM', color: '#1674c6', action: 'Tăng cường tiếp cận khách hàng và rà soát cơ hội bán hàng tại khu vực.', icon: 'mdi-trending-up' },
  retain: { title: 'Cần giữ chân', color: '#d08c1b', action: 'Ưu tiên chăm sóc tập thuê bao hiện hữu và rà soát các trường hợp thanh lý.', icon: 'mdi-shield-alert-outline' },
  critical: { title: 'Cần can thiệp', color: '#d94750', action: 'Phối hợp KT/KD/AM lập phương án phát triển mới và giữ chân theo khu vực.', icon: 'mdi-alert-outline' },
  unknown: { title: 'Chưa đánh giá', color: '#8193a3', action: 'Kiểm tra mẫu số hiện hữu và dữ liệu đầu vào trước khi đánh giá.', icon: 'mdi-information-outline' },
}
export const adCountKeys: Array<keyof AdCounts> = ['existing', 'developed', 'terminated', 'existingTerminated']
export const adUnitKey = (row: AdRow) => JSON.stringify([row.partitionCode, row.unitCode])
export const adAreaKey = (row: AdRow) => JSON.stringify([row.partitionCode, row.unitCode, row.areaCode])
export const adPercent = (value: number | null | undefined) => value == null ? '—' : `${huuNumber(value)}%`
export const adDate = (value: string) => value.split('-').reverse().join('/')
export const adEscape = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)
export const adChange = (value: number | null | undefined, suffix = 'điểm %') => value == null ? '—' : `${value > 0 ? '+' : ''}${huuNumber(value)} ${suffix}`
export const adDifference = (current: number | null, previous: number | null) => current == null || previous == null ? null : current - previous
export function adMetrics(counts: AdCounts): AdMetrics {
  const valid = (n: number | null) => n != null && Number.isFinite(n) && n >= 0
  const base = valid(counts.existing) && counts.existing! > 0 ? counts.existing : null
  const churnValid = base != null && valid(counts.existingTerminated) && counts.existingTerminated! <= base
  return { ...counts,
    attack: base != null && valid(counts.developed) ? counts.developed! / base * 100 : null,
    churn: churnValid ? counts.existingTerminated! / base! * 100 : null,
    retention: churnValid ? (base! - counts.existingTerminated!) / base! * 100 : null,
  }
}
export function adTotals(rows: AdRow[], service: AdService, period: 'current' | 'previous' = 'current'): AdMetrics {
  const counts = Object.fromEntries(adCountKeys.map(key => [key, huuSum(rows.map(row => row.services[service][period][key]))])) as unknown as AdCounts
  const metrics = adMetrics(counts)
  const invalidCohort = rows.some(row => {
    const item = row.services[service][period]
    return item.existing != null && item.existingTerminated != null && (item.existingTerminated < 0 || item.existing < 0 || item.existingTerminated > item.existing)
  })
  const invalidAttack = rows.some(row => {
    const item = row.services[service][period]
    return (item.existing != null && item.existing < 0) || (item.developed != null && item.developed < 0)
  })
  return { ...metrics, ...(invalidCohort ? { churn: null, retention: null } : {}), ...(invalidAttack ? { attack: null } : {}) }
}
export function adClassify(current: AdMetrics, baseline: AdMetrics): AdStatus {
  if (current.attack == null || current.churn == null || baseline.attack == null || baseline.churn == null) return 'unknown'
  const attackHigh = current.attack >= baseline.attack, churnLow = current.churn <= baseline.churn
  return attackHigh ? churnLow ? 'good' : 'retain' : churnLow ? 'grow' : 'critical'
}
const names = (rows: AdRow[], field: 'technicalStaff' | 'businessStaff' | 'amStaff') => [...new Set(rows.map(row => row[field]).filter(Boolean))].join('; ')
export function adSummaries(rows: AdRow[], service: AdService, dimension: 'unit' | 'area', baseline: AdMetrics): AdSummary[] {
  const grouped = new Map<string, AdRow[]>()
  for (const row of rows) { const key = dimension === 'unit' ? adUnitKey(row) : adAreaKey(row); if (!grouped.has(key)) grouped.set(key, []); grouped.get(key)!.push(row) }
  const summaries: AdSummary[] = [...grouped].map(([key, items]) => {
    const first = items[0]!, current = adTotals(items, service), previous = adTotals(items, service, 'previous')
    return { key, name: (dimension === 'unit' ? first.unitName : first.areaName) || 'Chưa xác định', unitName: first.unitName,
      unitKey: adUnitKey(first), areaCode: dimension === 'area' ? first.areaCode : '', areaCount: new Set(items.map(adAreaKey)).size,
      technicalStaff: names(items, 'technicalStaff'), businessStaff: names(items, 'businessStaff'), amStaff: names(items, 'amStaff'),
      current, previous, attackChange: adDifference(current.attack, previous.attack), retentionChange: adDifference(current.retention, previous.retention),
      attackGap: adDifference(current.attack, baseline.attack), churnGap: adDifference(current.churn, baseline.churn),
      status: adClassify(current, baseline), attackRank: null, retentionRank: null }
  })
  for (const key of dimension === 'unit' ? ['attack', 'retention'] as const : []) {
    const values = summaries.map(item => item.current[key]).filter((n): n is number => n != null).sort((a, b) => b - a)
    for (const item of summaries) { const value = item.current[key]; item[key === 'attack' ? 'attackRank' : 'retentionRank'] = value == null ? null : values.findIndex(n => Math.abs(n - value) < 1e-10) + 1 }
  }
  return summaries.sort((a, b) => (b.current.attack ?? -Infinity) - (a.current.attack ?? -Infinity) || a.name.localeCompare(b.name, 'vi'))
}
export function adIssues(rows: AdRow[]) {
  let missing = 0, invalid = 0
  for (const row of rows) for (const service of adServices) for (const period of ['current', 'previous'] as const) {
    const counts = row.services[service.value][period]
    if (adCountKeys.some(key => counts[key] == null)) missing++
    if (adCountKeys.some(key => counts[key] != null && counts[key]! < 0) || (counts.existingTerminated != null && counts.existing != null && counts.existingTerminated > counts.existing)) invalid++
  }
  const duplicate = rows.length - new Set(rows.map(adAreaKey)).size
  return { missing, invalid, duplicate }
}
