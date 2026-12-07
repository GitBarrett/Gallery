import { describe, expect, it } from 'vitest'
import type { Actor } from '../../identity'
import { listContestEntries, submitEntry, withdrawEntry } from './entries'
import type { ContestEntriesRepository, MemberPhotoCandidate, StoredContest } from './ports'

const now = new Date('2026-12-10T00:00:00Z')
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

const openContest: StoredContest = {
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

function makeRepo(overrides: Partial<ContestEntriesRepository> = {}): ContestEntriesRepository {
  const myPhoto: MemberPhotoCandidate = {
    id: 'p-1',
    userId: 'u-1',
    title: 'Snowfall',
    status: 'published',
    zoneId: null,
    gameVersionId: 'v-1',
    publishedAt: new Date('2026-12-02T00:00:00Z'),
  }
  return {
    findContestBySlug: async () => openContest,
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

describe('contest entries', () => {
  it('US-41.2 refuses a second active entry in the same contest', async () => {
    const res = await submitEntry({ repo: makeRepo({ hasActiveEntry: async () => true }), clock: { now: () => now } })({
      slug: 'winter-veil',
      photoId: 'p-1',
      actor,
    })
    expect(res).toEqual({ ok: false, error: { kind: 'conflict', reason: 'already_entered' } })
  })

  it('US-41.5 returns 403 when submitting another member capture', async () => {
    const res = await submitEntry({ repo: makeRepo(), clock: { now: () => now } })({
      slug: 'winter-veil',
      photoId: 'p-other',
      actor,
    })
    expect(res).toEqual({ ok: false, error: { kind: 'forbidden', reason: 'owner' } })
  })

  it('US-41.4 withdraws an active entry while open', async () => {
    const res = await withdrawEntry({ repo: makeRepo() })({ slug: 'winter-veil', actor })
    expect(res).toEqual({ ok: true, value: undefined })
  })

  it('US-12.4 marks removed captures with photoRemoved=true in contest entries', async () => {
    const repo = makeRepo({
      listContestEntries: async () => [
        {
          id: 'e-1',
          photoId: null,
          photoRemoved: true,
          title: null,
          authorUsername: 'Kaelys',
          score: 5,
          rank: 1,
          submittedAt: now,
        },
      ],
    })
    const res = await listContestEntries({ repo })({ slug: 'winter-veil' })
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.value.items[0]?.photoRemoved).toBe(true)
      expect(res.value.items[0]?.photoId).toBeNull()
    }
  })
})
