import { describe, expect, it } from 'vitest'
import { checkCaptureEligibility, checkMemberEligibility } from './eligibility'

const now = new Date('2026-12-10T00:00:00Z')

describe('contest eligibility domain', () => {
  it('US-41.3 checks member age >= 7d, verified, not suspended, not contest-banned', () => {
    expect(
      checkMemberEligibility({
        emailVerified: false,
        status: 'active',
        createdAt: new Date('2026-11-01T00:00:00Z'),
        contestBanUntil: null,
        now,
      }),
    ).toEqual({ eligible: false, reason: 'unverified' })

    expect(
      checkMemberEligibility({
        emailVerified: true,
        status: 'active',
        createdAt: new Date('2026-12-05T00:00:00Z'),
        contestBanUntil: null,
        now,
      }),
    ).toEqual({ eligible: false, reason: 'account_too_new' })

    expect(
      checkMemberEligibility({
        emailVerified: true,
        status: 'active',
        createdAt: new Date('2026-11-01T00:00:00Z'),
        contestBanUntil: new Date('2027-01-01T00:00:00Z'),
        now,
      }),
    ).toEqual({ eligible: false, reason: 'contest_banned' })

    expect(
      checkMemberEligibility({
        emailVerified: true,
        status: 'active',
        createdAt: new Date('2026-11-01T00:00:00Z'),
        contestBanUntil: null,
        now,
      }),
    ).toEqual({ eligible: true })
  })

  it('US-41.1 returns specific ineligibility reasons for zone, date, and already_entered', () => {
    const base = {
      id: 'p-1',
      status: 'published',
      zoneId: 'z-1',
      gameVersionId: 'v-1',
      publishedAt: new Date('2026-12-02T00:00:00Z'),
    }
    expect(checkCaptureEligibility({ photo: base, criteria: { zoneId: 'z-2' }, alreadyEnteredIds: new Set() })).toEqual(
      { eligible: false, reason: 'zone' },
    )
    expect(
      checkCaptureEligibility({
        photo: base,
        criteria: { minPublishedAt: '2026-12-05T00:00:00Z' },
        alreadyEnteredIds: new Set(),
      }),
    ).toEqual({ eligible: false, reason: 'date' })
    expect(checkCaptureEligibility({ photo: base, criteria: {}, alreadyEnteredIds: new Set(['p-1']) })).toEqual({
      eligible: false,
      reason: 'already_entered',
    })
    expect(checkCaptureEligibility({ photo: base, criteria: { zoneId: 'z-1' }, alreadyEnteredIds: new Set() })).toEqual(
      {
        eligible: true,
      },
    )
  })
})
