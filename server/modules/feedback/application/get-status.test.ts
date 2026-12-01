import { describe, expect, it } from 'vitest'
import { anActor } from '../../../../tests/builders/actor'
import { fixedClock } from '../../../../tests/fakes/fixed-clock'
import { inMemoryBugReportRepository } from '../../../../tests/fakes/in-memory-bug-report-repository'
import { inMemoryRateLimiter } from '../../../../tests/fakes/in-memory-rate-limiter'
import { BUG_REPORT_CATEGORIES, VISITOR_BUG_CATEGORY } from '../../../../shared/domain/feedback'
import { MEMBER_HOURLY_RULE, VISITOR_HOURLY_RULE } from '../domain/rules'
import { getBugReportStatus } from './get-status'

describe('getBugReportStatus', () => {
  it('US-60.2 US-60.3 US-60.8 reports visitor category restriction, hourly quota, and 3-spam block', async () => {
    const clock = fixedClock('2026-11-28T12:00:00Z')
    const { repo, reports, accountsCreated } = inMemoryBugReportRepository()
    const limiter = inMemoryRateLimiter(clock)
    const hmac = async (v: string) => `hmac:${v}`
    const getStatus = getBugReportStatus({ repo, limiter, hmac, clock })

    expect(await getStatus({ actor: null, ip: '198.51.100.1' })).toEqual({
      blocked: false,
      allowedCategories: [VISITOR_BUG_CATEGORY],
      remainingHour: 1,
      hourlyLimit: 1,
    })

    await limiter.consume(VISITOR_HOURLY_RULE, 'ip:hmac:198.51.100.1')
    expect(await getStatus({ actor: null, ip: '198.51.100.1' })).toEqual({
      blocked: false,
      allowedCategories: [VISITOR_BUG_CATEGORY],
      remainingHour: 0,
      hourlyLimit: 1,
      retryAfterSeconds: 3600,
    })

    const actor = anActor()
    accountsCreated.set(actor.id, new Date('2026-11-01T00:00:00Z'))
    await limiter.consume(MEMBER_HOURLY_RULE, `user:${actor.id}`)
    expect(await getStatus({ actor, ip: '198.51.100.1' })).toEqual({
      blocked: false,
      allowedCategories: [...BUG_REPORT_CATEGORIES],
      remainingHour: 2,
      hourlyLimit: 3,
    })

    for (let i = 0; i < 3; i++) {
      reports.push({
        id: `s-${i}`,
        userId: actor.id,
        ipHash: 'h',
        category: 'other',
        body: 'spam body text long enough',
        pageUrl: null,
        userAgent: null,
        screenshotKey: null,
        fingerprint: `fp-${i}`,
        duplicateOf: null,
        status: 'spam',
        createdAt: new Date('2026-11-20T00:00:00Z'),
      })
    }
    expect(await getStatus({ actor, ip: '198.51.100.1' })).toMatchObject({ blocked: true })
  })
})
