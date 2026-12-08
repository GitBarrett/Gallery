import { describe, expect, it, vi } from 'vitest'
import type { Actor } from '../../identity'
import { listContestEntries, listEligibility, submitEntry, withdrawEntry } from './entries'
import type { ContestEntriesRepository, MemberPhotoCandidate, StoredContest } from './ports'

const now = new Date('2026-12-10T00:00:00Z')
const clock = { now: () => now }
const actor: Actor = {
  id: 'u-1',
  username: 'Kaelys',
  role: 'user',
  status: 'active',
  emailVerified: true,
  mfaVerified: false,
  avatar: null,
  reauthAt: null,
}
const unverified: Actor = { ...actor, emailVerified: false }

const contest: StoredContest = {
  id: 'c-1',
  slug: 'winter-veil',
  titleEn: 'Winter Veil',
  titleFr: 'Voile d’hiver',
  descriptionEn: 'Snowy scenes across Azeroth.',
  descriptionFr: 'Scènes enneigées en Azeroth.',
  theme: 'Winter',
  bannerPhotoId: null,
  bannerLuminance: null,
  criteria: {},
  blindVote: false,
  status: 'open',
  startsAt: new Date('2026-12-01T00:00:00Z'),
  endsAt: new Date('2026-12-15T00:00:00Z'),
  extendedOnce: false,
  judgingEndsAt: null,
  closedAt: null,
  cancelledAt: null,
  cancelReason: null,
  createdBy: 'admin-1',
  entriesCount: 1,
}

const myPhoto: MemberPhotoCandidate = {
  id: 'p-1',
  userId: 'u-1',
  title: 'Snowfall',
  status: 'published',
  zoneId: null,
  gameVersionId: 'v-1',
  publishedAt: new Date('2026-12-02T00:00:00Z'),
}

function repo(overrides: Partial<ContestEntriesRepository> = {}): ContestEntriesRepository {
  return {
    findContestBySlug: async () => contest,
    memberProfile: async () => ({ createdAt: new Date('2026-11-01T00:00:00Z'), contestBanUntil: null }),
    hasActiveEntry: async () => false,
    listMemberPhotos: async () => [myPhoto],
    activeEnteredPhotoIds: async () => new Set(),
    findPhoto: async (id) => (id === 'p-1' ? myPhoto : { ...myPhoto, id, userId: 'other-user' }),
    createEntry: async () => {},
    withdrawActiveEntry: async () => true,
    listContestEntries: async () => [],
    ...overrides,
  }
}

describe('contest entries rules (US-41, US-42)', () => {
  it('US-41.1 hides eligibility for a contest that is not open, and for a member without profile', async () => {
    expect(
      await listEligibility({ repo: repo({ findContestBySlug: async () => null }), clock })({ slug: 'x', actor }),
    ).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
    expect(
      await listEligibility({
        repo: repo({ findContestBySlug: async () => ({ ...contest, status: 'judging' }) }),
        clock,
      })({
        slug: 'x',
        actor,
      }),
    ).toEqual({ ok: false, error: { kind: 'not_found' } })
    expect(
      await listEligibility({ repo: repo({ memberProfile: async () => null }), clock })({ slug: 'x', actor }),
    ).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
  })

  it('US-41.1 explains each capture and the member when they are not eligible', async () => {
    const res = await listEligibility({
      repo: repo({ activeEnteredPhotoIds: async () => new Set(['p-1']) }),
      clock,
    })({ slug: 'winter-veil', actor: unverified })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.value.memberEligible).toBe(false)
    expect(res.value.memberReason).not.toBeNull()
    expect(res.value.captures).toHaveLength(1)
    expect(res.value.captures[0]).toMatchObject({ id: 'p-1', eligible: false })
    expect(res.value.captures[0]!.reason).not.toBeNull()
  })

  it('US-41.1 reports an eligible member with an eligible capture', async () => {
    const res = await listEligibility({ repo: repo(), clock })({ slug: 'winter-veil', actor })
    expect(res.ok && res.value).toMatchObject({
      memberEligible: true,
      memberReason: null,
      hasActiveEntry: false,
      captures: [{ id: 'p-1', eligible: true, reason: null }],
    })
  })

  it('US-41.2 refuses an entry to a contest that is not open, or to an unknown one', async () => {
    expect(
      await submitEntry({ repo: repo({ findContestBySlug: async () => null }), clock })({
        slug: 'x',
        photoId: 'p-1',
        actor,
      }),
    ).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
    expect(
      await submitEntry({
        repo: repo({ findContestBySlug: async () => ({ ...contest, status: 'scheduled' }) }),
        clock,
      })({
        slug: 'x',
        photoId: 'p-1',
        actor,
      }),
    ).toEqual({ ok: false, error: { kind: 'conflict', reason: 'contest_not_open' } })
  })

  it('US-41.1 refuses an entry from an ineligible member, or a member without profile', async () => {
    expect(await submitEntry({ repo: repo(), clock })({ slug: 'x', photoId: 'p-1', actor: unverified })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'role' },
    })
    expect(
      await submitEntry({ repo: repo({ memberProfile: async () => null }), clock })({
        slug: 'x',
        photoId: 'p-1',
        actor,
      }),
    ).toEqual({ ok: false, error: { kind: 'not_found' } })
  })

  it('US-41.2 refuses a second entry, an unknown capture, and a capture of another member', async () => {
    const submit = (r: ContestEntriesRepository, photoId = 'p-1') =>
      submitEntry({ repo: r, clock })({ slug: 'x', photoId, actor })
    expect(await submit(repo({ hasActiveEntry: async () => true }))).toEqual({
      ok: false,
      error: { kind: 'conflict', reason: 'already_entered' },
    })
    expect(await submit(repo({ findPhoto: async () => null }), 'missing')).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
    expect(await submit(repo(), 'p-9')).toEqual({ ok: false, error: { kind: 'forbidden', reason: 'owner' } })
  })

  it('US-41.3 refuses a capture the contest rules reject, and records an eligible one', async () => {
    const enteredElsewhere = repo({ activeEnteredPhotoIds: async () => new Set(['p-1']) })
    const res = await submitEntry({ repo: enteredElsewhere, clock })({ slug: 'x', photoId: 'p-1', actor })
    expect(res.ok).toBe(false)
    expect(res.ok === false && res.error.kind).toBe('invalid')

    const createEntry = vi.fn(async () => {})
    expect(await submitEntry({ repo: repo({ createEntry }), clock })({ slug: 'x', photoId: 'p-1', actor })).toEqual({
      ok: true,
      value: undefined,
    })
    expect(createEntry).toHaveBeenCalledWith('c-1', 'u-1', 'p-1')
  })

  it('US-41.4 withdraws the entry only while the contest is open', async () => {
    expect(await withdrawEntry({ repo: repo({ findContestBySlug: async () => null }) })({ slug: 'x', actor })).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
    expect(
      await withdrawEntry({ repo: repo({ findContestBySlug: async () => ({ ...contest, status: 'judging' }) }) })({
        slug: 'x',
        actor,
      }),
    ).toEqual({ ok: false, error: { kind: 'conflict', reason: 'contest_not_open' } })
    expect(
      await withdrawEntry({ repo: repo({ withdrawActiveEntry: async () => false }) })({ slug: 'x', actor }),
    ).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
  })

  const row = {
    id: 'e-1',
    photoId: 'p-1',
    photoRemoved: false,
    title: 'Snowfall',
    authorUsername: 'Kaelys',
    score: 42,
    rank: 1,
    submittedAt: new Date('2026-12-02T00:00:00Z'),
  }

  it('US-42.1 hides the contest entries of a draft, and empties those of a cancelled contest', async () => {
    expect(
      await listContestEntries({ repo: repo({ findContestBySlug: async () => ({ ...contest, status: 'draft' }) }) })({
        slug: 'x',
      }),
    ).toEqual({ ok: false, error: { kind: 'not_found' } })
    expect(
      await listContestEntries({
        repo: repo({ findContestBySlug: async () => ({ ...contest, status: 'cancelled' }) }),
      })({ slug: 'x' }),
    ).toEqual({ ok: true, value: { blindVote: false, items: [] } })
  })

  it('US-42.4 hides scores and ranks while a blind vote is open, and shows them afterwards', async () => {
    const blindOpen = await listContestEntries({
      repo: repo({
        findContestBySlug: async () => ({ ...contest, blindVote: true }),
        listContestEntries: async () => [row],
      }),
    })({ slug: 'x' })
    expect(blindOpen.ok && blindOpen.value.items[0]).toMatchObject({
      score: null,
      rank: null,
      author: { username: 'Kaelys' },
    })

    const closed = await listContestEntries({
      repo: repo({
        findContestBySlug: async () => ({ ...contest, status: 'closed', blindVote: true }),
        listContestEntries: async () => [{ ...row, photoRemoved: true, photoId: null, title: null }],
      }),
    })({ slug: 'x' })
    expect(closed.ok && closed.value.items[0]).toMatchObject({ score: 42, rank: 1, photoRemoved: true, photoId: null })
  })
})
