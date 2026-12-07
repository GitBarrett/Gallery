import { describe, expect, it } from 'vitest'
import { nextLifecycleStep, validateContestCreation, validateOpenContestUpdate } from './lifecycle'

const d = (iso: string) => new Date(iso)

describe('contest lifecycle domain', () => {
  it('US-40.2 rejects duration outside 7-30 days and banner luminance > 0.6', () => {
    expect(validateContestCreation({ startsAt: d('2026-12-01T00:00:00Z'), endsAt: d('2026-12-05T00:00:00Z') })).toEqual(
      { field: 'dates', reason: 'duration_out_of_range' },
    )
    expect(validateContestCreation({ startsAt: d('2026-12-01T00:00:00Z'), endsAt: d('2027-01-05T00:00:00Z') })).toEqual(
      { field: 'dates', reason: 'duration_out_of_range' },
    )
    expect(
      validateContestCreation({
        startsAt: d('2026-12-01T00:00:00Z'),
        endsAt: d('2026-12-15T00:00:00Z'),
        bannerLuminance: 0.61,
      }),
    ).toEqual({ field: 'bannerLuminance', reason: 'luminance_too_high' })
    expect(
      validateContestCreation({
        startsAt: d('2026-12-01T00:00:00Z'),
        endsAt: d('2026-12-15T00:00:00Z'),
        bannerLuminance: 0.6,
      }),
    ).toBeNull()
  })

  it('US-40.3 blocks criteria change or shortening on an open contest, allows extending end date', () => {
    const existing = { endsAt: d('2026-12-15T00:00:00Z'), criteria: { zoneId: 'z1' }, blindVote: false }
    expect(validateOpenContestUpdate(existing, { criteria: { zoneId: 'z2' } })).toEqual({
      field: 'criteria',
      reason: 'locked_while_open',
    })
    expect(validateOpenContestUpdate(existing, { endsAt: d('2026-12-10T00:00:00Z') })).toEqual({
      field: 'endsAt',
      reason: 'cannot_shorten_open_contest',
    })
    expect(validateOpenContestUpdate(existing, { endsAt: d('2026-12-20T00:00:00Z') })).toBeNull()
  })

  it('US-44.1-44.4 transitions scheduled -> open -> extended/judging -> closed idempotently', () => {
    const startsAt = d('2026-12-01T00:00:00Z')
    const endsAt = d('2026-12-15T00:00:00Z')

    // scheduled -> open at startsAt
    expect(
      nextLifecycleStep(
        { status: 'scheduled', startsAt, endsAt, extendedOnce: false, judgingEndsAt: null },
        0,
        startsAt,
      ),
    ).toEqual({ action: 'open' })

    // open -> judging (48h) when >= 10 entries
    expect(
      nextLifecycleStep({ status: 'open', startsAt, endsAt, extendedOnce: false, judgingEndsAt: null }, 10, endsAt),
    ).toEqual({ action: 'start_judging', judgingEndsAt: d('2026-12-17T00:00:00Z') })

    // open -> extended +7d once when < 10 entries
    expect(
      nextLifecycleStep({ status: 'open', startsAt, endsAt, extendedOnce: false, judgingEndsAt: null }, 5, endsAt),
    ).toEqual({ action: 'extend', newEndsAt: d('2026-12-22T00:00:00Z') })

    // open (already extended) & < 3 entries -> close without podium
    expect(
      nextLifecycleStep(
        { status: 'open', startsAt, endsAt: d('2026-12-22T00:00:00Z'), extendedOnce: true, judgingEndsAt: null },
        2,
        d('2026-12-22T00:00:00Z'),
      ),
    ).toEqual({ action: 'close_without_podium', closedAt: d('2026-12-22T00:00:00Z') })

    // judging -> closed at judgingEndsAt
    expect(
      nextLifecycleStep(
        { status: 'judging', startsAt, endsAt, extendedOnce: false, judgingEndsAt: d('2026-12-17T00:00:00Z') },
        10,
        d('2026-12-17T00:00:00Z'),
      ),
    ).toEqual({ action: 'close_with_podium', closedAt: d('2026-12-17T00:00:00Z') })

    // idempotence: already closed -> null
    expect(
      nextLifecycleStep(
        { status: 'closed', startsAt, endsAt, extendedOnce: false, judgingEndsAt: d('2026-12-17T00:00:00Z') },
        10,
        d('2026-12-18T00:00:00Z'),
      ),
    ).toBeNull()
  })
})
