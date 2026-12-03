// Lighthouse thresholds of US-68.2 (03-architecture.md § Budgets de performance), as scores out of 100.
// PWA installability is no longer measured by Lighthouse 12+: checked by an E2E test of the manifest (Q27, T-09a).
const THRESHOLDS = { performance: 85, accessibility: 95, 'best-practices': 95 }

// Budgets of US-68.1 and 03 § Budgets de performance, transferred sizes in bytes. JavaScript: 250 KiB instead of 170
// (Q113). INP needs a real interaction: Lighthouse navigations do not measure it (Total Blocking Time weighs in the
// performance score instead).
export const BUDGETS = { script: 250 * 1024, homeTotal: 1.2 * 1024 * 1024, lcp: 2500, cls: 0.1 }

/** Readable unmet thresholds; a missing category counts as a failure. */
export function failedThresholds(scores) {
  return Object.entries(THRESHOLDS).flatMap(([category, min]) => {
    if (typeof scores[category] !== 'number') return [`${category} absent`]
    const score = Math.round(scores[category] * 100)
    return score < min ? [`${category} ${score} < ${min}`] : []
  })
}

/** Unmet budgets (all strict maxima) of a page from its `{ script, total, lcp, cls }`; the weight budget only
 * applies to the home page. */
export function failedBudgets(metrics, isHome) {
  const kib = (bytes) => `${Math.round(bytes / 1024)} KiB`
  const checks = [
    ['script', 'JavaScript', kib],
    ...(isHome ? [['total', 'home weight', kib, 'homeTotal']] : []),
    ['lcp', 'LCP', (ms) => `${Math.round(ms)} ms`],
    ['cls', 'CLS', (v) => v.toFixed(3)],
  ]
  return checks.flatMap(([key, label, show, budget = key]) => {
    const value = metrics[key]
    if (typeof value !== 'number') return [`${label} absent`]
    return value >= BUDGETS[budget] ? [`${label} ${show(value)} ≥ ${show(BUDGETS[budget])}`] : []
  })
}

/** Median value of each key over several runs. */
export function median(runs) {
  return Object.fromEntries(
    Object.keys(runs[0]).map((key) => {
      const sorted = runs.map((run) => run[key]).sort((a, b) => a - b)
      return [key, sorted[Math.floor(sorted.length / 2)]]
    }),
  )
}

/** 95th percentile (nearest rank) of durations. */
export function p95(durations) {
  const sorted = [...durations].sort((a, b) => a - b)
  return sorted[Math.ceil(sorted.length * 0.95) - 1]
}

/** Duration of the `app` entry of a Server-Timing header (server/plugins/server-timing.ts), undefined without it. */
export function appDuration(header) {
  const match = header?.match(/(?:^|,)\s*app;dur=([\d.]+)/)
  return match ? Number(match[1]) : undefined
}
