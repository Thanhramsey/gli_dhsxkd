import type { AdMetrics, AdSummary } from '../types/attack-defense'

export type AdObjective = 'retain' | 'grow'
export type AdAssessment = 'unavailable' | 'both-worse' | 'retention-worse' | 'growth-worse' | 'stable'
export interface AdTarget { actual: number; limit: number; gap: number; rate: number; reference: number; existing: number }
export interface AdPriority extends AdTarget { item: AdSummary; share: number }
const nonnegative = (value: number | null): value is number => value != null && Number.isFinite(value) && value >= 0

/** Fixed reference on the current cohort, not a forecast or a change to completed results. */
export function adTarget(metrics: AdMetrics, reference: AdMetrics, objective: AdObjective): AdTarget | null {
  const existing = metrics.existing
  const rate = objective === 'retain' ? metrics.churn : metrics.attack
  const benchmark = objective === 'retain' ? reference.churn : reference.attack
  const actual = objective === 'retain' ? metrics.existingTerminated : metrics.developed
  if (!nonnegative(existing) || existing === 0 || !nonnegative(actual) || !nonnegative(rate) || !nonnegative(benchmark)) return null
  if (objective === 'retain' && (actual > existing || benchmark > 100)) return null
  const raw = existing * benchmark / 100
  // Remove only floating-point noise around an exact integer, before discrete rounding.
  const snapped = Math.abs(raw - Math.round(raw)) < 1e-9 ? Math.round(raw) : raw
  const limit = objective === 'retain' ? Math.floor(snapped) : Math.ceil(snapped)
  const gap = Math.max(0, objective === 'retain' ? actual - limit : limit - actual)
  return { actual, limit, gap, rate, reference: benchmark, existing }
}

export function adAnalyze(items: AdSummary[], current: AdMetrics, previous: AdMetrics, baseline: AdMetrics) {
  const comparable = [current.attack, previous.attack, current.churn, previous.churn].every(nonnegative)
  const growthWorse = comparable && current.attack! < previous.attack!
  const retentionWorse = comparable && current.churn! > previous.churn!
  const assessment: AdAssessment = !comparable ? 'unavailable' : growthWorse && retentionWorse ? 'both-worse' : retentionWorse ? 'retention-worse' : growthWorse ? 'growth-worse' : 'stable'
  function priorities(objective: AdObjective) {
    const evaluated = items.map(item => ({ item, target: adTarget(item.current, baseline, objective) }))
    const entries = evaluated.flatMap(({ item, target }) => target && target.gap > 0 ? [{ ...target, item, share: 0 }] : [])
      .sort((a, b) => b.gap - a.gap || b.actual - a.actual || a.item.key.localeCompare(b.item.key))
    const total = entries.reduce((sum, entry) => sum + entry.gap, 0)
    for (const entry of entries) entry.share = entry.gap / total * 100
    return { entries, total, assessed: evaluated.filter(entry => entry.target != null).length,
      excluded: evaluated.filter(entry => entry.target == null).length,
      topShare: total ? entries.slice(0, 3).reduce((sum, entry) => sum + entry.gap, 0) / total * 100 : 0 }
  }
  function drivers(field: 'existingTerminated' | 'developed', direction: 1 | -1) {
    let assessed = 0
    const entries = items.flatMap(item => {
      const now = item.current[field], before = item.previous[field]
      if (!nonnegative(now) || !nonnegative(before)) return []
      if (field === 'existingTerminated' && [item.current, item.previous].some(metrics => !nonnegative(metrics.existing) || metrics.existingTerminated! > metrics.existing!)) return []
      assessed++
      const change = (now - before) * direction
      return change > 0 ? [{ item, change, share: 0 }] : []
    }).sort((a, b) => b.change - a.change || a.item.key.localeCompare(b.item.key))
    const total = entries.reduce((sum, entry) => sum + entry.change, 0)
    for (const entry of entries) entry.share = entry.change / total * 100
    return { entries, total, assessed, excluded: items.length - assessed }
  }
  return { assessment, retain: priorities('retain'), grow: priorities('grow'),
    churnIncrease: drivers('existingTerminated', 1), developmentDrop: drivers('developed', -1),
    previousTargets: { retain: adTarget(current, previous, 'retain'), grow: adTarget(current, previous, 'grow') } }
}
