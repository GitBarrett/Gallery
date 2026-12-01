import { describe, expect, it } from 'vitest'
import { ELIGIBLE_REPORTER_AGE_MS, isEligibleReporter } from './reports'

describe('isEligibleReporter', () => {
  const now = new Date('2026-11-24T12:00:00Z')

  it('US-51.2 accepts active accounts verified for more than 7 days', () => {
    const oldEnough = new Date(now.getTime() - ELIGIBLE_REPORTER_AGE_MS - 1)
    expect(isEligibleReporter({ emailVerifiedAt: oldEnough, status: 'active' }, now)).toBe(true)
  })

  it('US-51.2 refuses unverified, under-7-day, or sanctioned accounts', () => {
    const tooYoung = new Date(now.getTime() - ELIGIBLE_REPORTER_AGE_MS + 60_000)
    const oldEnough = new Date(now.getTime() - ELIGIBLE_REPORTER_AGE_MS - 1)
    expect(isEligibleReporter({ emailVerifiedAt: null, status: 'active' }, now)).toBe(false)
    expect(isEligibleReporter({ emailVerifiedAt: tooYoung, status: 'active' }, now)).toBe(false)
    expect(isEligibleReporter({ emailVerifiedAt: oldEnough, status: 'suspended' }, now)).toBe(false)
  })
})
