import { describe, expect, it } from 'vitest'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import type { Actor } from '../../identity'
import { cancelContest, createContest, runContestLifecycle } from './contests'
import type { ContestsRepository, StoredContest } from './ports'

const admin: Actor = {
  id: 'admin-1',
  username: 'Thrall',
  role: 'admin',
  status: 'active',
  emailVerified: true,
  mfaVerified: true,
  avatar: null,
  reauthAt: new Date('2026-12-01T00:00:00Z'),
}
const member: Actor = { ...admin, id: 'u-1', role: 'user', mfaVerified: false }

function makeRepo(initial: StoredContest[]): ContestsRepository {
  const store = new Map(initial.map((c) => [c.id, { ...c }]))
  return {
    listAll: async () => [...store.values()],
    listPublic: async () => [...store.values()].filter((c) => c.status !== 'draft'),
    findById: async (id) => store.get(id) ?? null,
    findBySlug: async (slug) => [...store.values()].find((c) => c.slug === slug) ?? null,
    create: async (input) => {
      const created: StoredContest = {
        ...input,
        id: 'c-new',
        status: 'draft',
        extendedOnce: false,
        judgingEndsAt: null,
        closedAt: null,
        cancelledAt: null,
        cancelReason: null,
        entriesCount: 0,
      }
      store.set(created.id, created)
      return created
    },
    publish: async (id) => {
      const c = store.get(id)
      if (!c || c.status !== 'draft') return null
      c.status = 'scheduled'
      return c
    },
    update: async (id, patch) => {
      const c = store.get(id)
      if (!c) return null
      Object.assign(c, patch)
      return c
    },
    cancel: async (id, reason, at) => {
      const c = store.get(id)
      if (!c || c.status === 'closed' || c.status === 'cancelled') return null
      c.status = 'cancelled'
      c.cancelReason = reason
      c.cancelledAt = at
      c.entriesCount = 0
      return { contest: c, participantIds: ['p-1', 'p-2'] }
    },
    listPendingLifecycle: async () =>
      [...store.values()].filter((c) => c.status === 'scheduled' || c.status === 'open' || c.status === 'judging'),
    transitionOpen: async (id) => {
      const c = store.get(id)
      if (!c || c.status !== 'scheduled') return false
      c.status = 'open'
      return true
    },
    transitionExtend: async (id, newEndsAt) => {
      const c = store.get(id)
      if (!c || c.status !== 'open' || c.extendedOnce) return { applied: false, participantIds: [] }
      c.endsAt = newEndsAt
      c.extendedOnce = true
      return { applied: true, participantIds: ['p-1'] }
    },
    transitionJudging: async (id, judgingEndsAt) => {
      const c = store.get(id)
      if (!c || c.status !== 'open') return false
      c.status = 'judging'
      c.judgingEndsAt = judgingEndsAt
      return true
    },
    transitionClose: async (id, closedAt) => {
      const c = store.get(id)
      if (!c || (c.status !== 'open' && c.status !== 'judging')) return { applied: false, participantIds: [] }
      c.status = 'closed'
      c.closedAt = closedAt
      return { applied: true, participantIds: ['p-1'] }
    },
    contestSubscriberIds: async () => ['sub-1'],
    findWinnerContestByPhoto: async () => null,
  }
}

describe('contests application', () => {
  it('US-40.5 forbids non-admin from creating a contest', async () => {
    const repo = makeRepo([])
    const res = await createContest({ repo })({
      actor: member,
      slug: 'winter-veil',
      titleEn: 'Winter Veil',
      titleFr: 'Voile d’hiver',
      descriptionEn: 'Capture snowy landscapes across Azeroth.',
      descriptionFr: 'Capturez les paysages enneigés d’Azeroth.',
      theme: 'Winter',
      startsAt: '2026-12-01T00:00:00Z',
      endsAt: '2026-12-15T00:00:00Z',
    })
    expect(res).toEqual({ ok: false, error: { kind: 'forbidden', reason: 'role' } })
  })

  it('US-46.1 cancels a contest, releases entries, and notifies participants', async () => {
    const contest: StoredContest = {
      id: 'c-1',
      slug: 'winter-veil',
      titleEn: 'Winter Veil',
      titleFr: 'Voile d’hiver',
      descriptionEn: 'Capture snowy landscapes across Azeroth.',
      descriptionFr: 'Capturez les paysages enneigés d’Azeroth.',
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
      entriesCount: 2,
    }
    const repo = makeRepo([contest])
    const events: unknown[] = []
    const uow: UnitOfWork<ContestsRepository> = { run: (fn) => fn(repo, (e) => events.push(e)) }
    const res = await cancelContest({ uow, clock: { now: () => new Date('2026-12-05T00:00:00Z') } })({
      actor: admin,
      id: 'c-1',
      reason: 'Theme conflict',
    })
    expect(res.ok).toBe(true)
    if (res.ok) expect(res.value.status).toBe('cancelled')
    expect(events).toHaveLength(2)
  })

  it('US-40.4 & US-44.4 runs lifecycle cron idempotently on simulated clock', async () => {
    const scheduled: StoredContest = {
      id: 'c-1',
      slug: 'winter-veil',
      titleEn: 'Winter Veil',
      titleFr: 'Voile d’hiver',
      descriptionEn: 'Capture snowy landscapes across Azeroth.',
      descriptionFr: 'Capturez les paysages enneigés d’Azeroth.',
      theme: 'Winter',
      bannerPhotoId: null,
      bannerLuminance: null,
      criteria: {},
      blindVote: false,
      status: 'scheduled',
      startsAt: new Date('2026-12-01T00:00:00Z'),
      endsAt: new Date('2026-12-15T00:00:00Z'),
      extendedOnce: false,
      judgingEndsAt: null,
      closedAt: null,
      cancelledAt: null,
      cancelReason: null,
      createdBy: 'admin-1',
      entriesCount: 0,
    }
    const repo = makeRepo([scheduled])
    const events: unknown[] = []
    const uow: UnitOfWork<ContestsRepository> = { run: (fn) => fn(repo, (e) => events.push(e)) }
    const cron = runContestLifecycle({
      uow,
      clock: { now: () => new Date('2026-12-01T00:05:00Z') },
      enabled: async () => true,
    })

    expect(await cron()).toEqual({ transitions: 1 })
    expect(events).toHaveLength(1)
    // Running again on same window is a no-op (idempotent)
    expect(await cron()).toEqual({ transitions: 0 })
    expect(events).toHaveLength(1)
  })
})
