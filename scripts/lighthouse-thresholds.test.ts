import { describe, expect, it } from 'vitest'
import { appDuration, failedBudgets, failedThresholds, median, p95 } from './lighthouse-thresholds.mjs'

const KIB = 1024
const page = { script: 249 * KIB, total: 1100 * KIB, lcp: 2400, cls: 0.05 }

describe('Lighthouse thresholds (US-68.2)', () => {
  it('US-68.2 fails when Performance < 85, Accessibility < 95 or Best practices < 95', () => {
    expect(failedThresholds({ performance: 0.85, accessibility: 0.95, 'best-practices': 0.95, seo: 0.5 })).toEqual([])
    expect(failedThresholds({ performance: 0.84, accessibility: 0.94, 'best-practices': 0.9 })).toEqual([
      'performance 84 < 85',
      'accessibility 94 < 95',
      'best-practices 90 < 95',
    ])
  })

  it('treats a missing category as a failure', () => {
    expect(failedThresholds({ performance: 1, accessibility: 1 })).toEqual(['best-practices absent'])
  })

  it('keeps the median value of each key across runs', () => {
    expect(median([{ performance: 0.7 }, { performance: 0.95 }, { performance: 0.9 }])).toEqual({ performance: 0.9 })
  })
})

describe('Performance budgets (US-68.1, Q113)', () => {
  it('US-68.1 fails when LCP ≥ 2.5 s, CLS ≥ 0.1 or the JavaScript reaches 250 KiB', () => {
    expect(failedBudgets(page, false)).toEqual([])
    expect(failedBudgets({ ...page, script: 250 * KIB, lcp: 2500, cls: 0.1 }, false)).toEqual([
      'JavaScript 250 KiB ≥ 250 KiB',
      'LCP 2500 ms ≥ 2500 ms',
      'CLS 0.100 ≥ 0.100',
    ])
  })

  it('applies the 1.2 MiB weight budget to the home page only', () => {
    const heavy = { ...page, total: 1300 * KIB }
    expect(failedBudgets(heavy, false)).toEqual([])
    expect(failedBudgets(heavy, true)).toEqual(['home weight 1300 KiB ≥ 1229 KiB'])
  })

  it('treats a missing measure as a failure', () => {
    expect(failedBudgets({ ...page, lcp: undefined }, false)).toEqual(['LCP absent'])
  })
})

describe('API latency (US-68.4)', () => {
  it('US-68.4 takes the 95th percentile of the measured durations', () => {
    const durations = Array.from({ length: 20 }, (_, i) => (i + 1) * 10) // 10 … 200 ms
    expect(p95(durations)).toBe(190)
    expect(p95([300, 5, 7])).toBe(300)
  })

  it('US-68.4 reads the time spent in the Worker from Server-Timing, among other entries', () => {
    expect(appDuration('app;dur=42')).toBe(42)
    expect(appDuration('cfExtPri;desc="x", app;dur=7.5')).toBe(7.5)
    expect(appDuration('cache;dur=3')).toBeUndefined()
    expect(appDuration(null)).toBeUndefined()
  })
})
