import { describe, expect, it } from 'vitest'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import type { Actor } from '../../identity'
import {
  cancelContest,
  createContest,
  getContestWinnerForPhoto,
  getPublicContest,
  listAdminContests,
  listPublicContests,
  publishContest,
  runContestLifecycle,
  updateContest,
} from './contests'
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
const suspendedAdmin: Actor = { ...admin, status: 'suspended' }

const DAY = 24 * 60 * 60_000
const base = (over: Partial<StoredContest> = {}): StoredContest => ({
  id: 'c-1',
  slug: 'winter-veil',
  titleEn: 'Winter Veil',
  titleFr: 'Voile d’hiver',
  descriptionEn: 'Capture snowy landscapes across Azeroth.',
  descriptionFr: 'Capturez les paysages enneigés.',
  theme: 'Winter',
  bannerPhotoId: null,
  bannerLuminance: null,
  criteria: {},
  blindVote: false,
  status: 'draft',
  startsAt: new Date('2026-12-01T00:00:00Z'),
  endsAt: new Date('2026-12-15T00:00:00Z'),
  extendedOnce: false,
  judgingEndsAt: null,
  closedAt: null,
  cancelledAt: null,
  cancelReason: null,
  createdBy: 'admin-1',
  entriesCount: 12,
  ...over,
})

/** In-memory repository; `cancelResult` and `winner` let a test force the rare answers. */
function makeRepo(initial: StoredContest[], opts: { cancelResult?: null; winner?: boolean } = {}) {
  const store = new Map(initial.map((c) => [c.id, { ...c }]))
  const repo: ContestsRepository = {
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
      // Like Drizzle's set(): an undefined field is left as it is
      for (const [key, value] of Object.entries(patch)) if (value !== undefined) Object.assign(c, { [key]: value })
      return c
    },
    cancel: async (id, reason, at) => {
      if (opts.cancelResult === null) return null
      const c = store.get(id)
      if (!c || c.status === 'closed' || c.status === 'cancelled') return null
      c.status = 'cancelled'
      c.cancelReason = reason
      c.cancelledAt = at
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
    findWinnerContestByPhoto: async () =>
      opts.winner ? { slug: 'winter-veil', titleEn: 'Winter Veil', titleFr: 'Voile d’hiver' } : null,
  }
  return { repo, store }
}

const events: unknown[] = []
const uowOf = (repo: ContestsRepository): UnitOfWork<ContestsRepository> => ({
  run: (fn) => fn(repo, (e) => events.push(e)),
})
const NOW = new Date('2026-12-16T00:00:00Z')
const clock = { now: () => NOW }

const createInput = {
  slug: 'frost-hunt',
  titleEn: 'Frost Hunt',
  titleFr: 'Chasse givrée',
  descriptionEn: 'Hunt the frost in every zone.',
  descriptionFr: 'Chassez le givre dans chaque zone.',
  theme: 'Frost',
  startsAt: '2027-01-01T00:00:00Z',
  endsAt: new Date(Date.parse('2027-01-01T00:00:00Z') + 10 * DAY).toISOString(),
}

describe('contests admin use cases', () => {
  it('US-40.5 lists every contest to an admin, and refuses members', async () => {
    const { repo } = makeRepo([base()])
    expect(await listAdminContests({ repo })({ actor: member })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'role' },
    })
    const listed = await listAdminContests({ repo })({ actor: admin })
    expect(listed.ok && listed.value.map((c) => c.slug)).toEqual(['winter-veil'])
  })

  it('US-40.4 lists public contests without drafts', async () => {
    const { repo } = makeRepo([
      base({ id: 'a', slug: 'a', status: 'draft' }),
      base({ id: 'b', slug: 'b', status: 'open' }),
    ])
    expect((await listPublicContests({ repo })()).map((c) => c.slug)).toEqual(['b'])
  })

  it('US-40.4 serves a public contest by slug, and hides drafts and unknown slugs', async () => {
    const { repo } = makeRepo([base({ status: 'draft' }), base({ id: 'c-2', slug: 'open-one', status: 'open' })])
    expect(await getPublicContest({ repo })({ slug: 'winter-veil' })).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
    expect(await getPublicContest({ repo })({ slug: 'unknown' })).toEqual({ ok: false, error: { kind: 'not_found' } })
    const found = await getPublicContest({ repo })({ slug: 'open-one' })
    expect(found.ok && found.value.status).toBe('open')
  })

  it('US-45.3 names the contest a capture won, or null', async () => {
    const won = makeRepo([], { winner: true }).repo
    expect(await getContestWinnerForPhoto({ repo: won })({ photoId: 'p' })).toEqual({
      contest: { slug: 'winter-veil', titleEn: 'Winter Veil', titleFr: 'Voile d’hiver' },
    })
    const none = makeRepo([]).repo
    expect(await getContestWinnerForPhoto({ repo: none })({ photoId: 'p' })).toEqual({ contest: null })
  })

  it('US-40.2 creates a draft contest for an active admin', async () => {
    const { repo } = makeRepo([])
    const res = await createContest({ repo })({ actor: admin, ...createInput })
    expect(res.ok && res.value).toMatchObject({ slug: 'frost-hunt', status: 'draft', winner: null })
  })

  it('US-40.2 refuses a suspended admin, a duration out of range, a luminance too high, and a taken slug', async () => {
    const { repo } = makeRepo([base({ slug: 'frost-hunt' })])
    expect(await createContest({ repo })({ actor: suspendedAdmin, ...createInput })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'suspended' },
    })
    const short = await createContest({ repo })({ actor: admin, ...createInput, endsAt: '2027-01-02T00:00:00Z' })
    expect(short).toEqual({ ok: false, error: { kind: 'invalid', field: 'dates', reason: 'duration_out_of_range' } })
    const bright = await createContest({ repo })({ actor: admin, ...createInput, bannerLuminance: 0.9 })
    expect(bright).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'bannerLuminance', reason: 'luminance_too_high' },
    })
    const taken = await createContest({ repo })({ actor: admin, ...createInput })
    expect(taken).toEqual({ ok: false, error: { kind: 'conflict', reason: 'slug_taken' } })
  })

  it('US-40.1 publishes a draft, and refuses a contest that is not a draft', async () => {
    const { repo } = makeRepo([base({ status: 'draft' }), base({ id: 'c-2', slug: 'x', status: 'open' })])
    const ok = await publishContest({ repo })({ actor: admin, id: 'c-1' })
    expect(ok.ok && ok.value.status).toBe('scheduled')
    expect(await publishContest({ repo })({ actor: admin, id: 'c-2' })).toEqual({
      ok: false,
      error: { kind: 'conflict', reason: 'not_draft' },
    })
    expect(await publishContest({ repo })({ actor: member, id: 'c-1' })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'role' },
    })
    expect(await publishContest({ repo })({ actor: suspendedAdmin, id: 'c-1' })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'suspended' },
    })
  })

  it('US-40.3 updates a draft, and refuses unknown, ended and invalid edits', async () => {
    const { repo } = makeRepo([base({ status: 'draft' }), base({ id: 'c-closed', slug: 'closed', status: 'closed' })])
    const renamed = await updateContest({ repo })({ actor: admin, id: 'c-1', titleEn: 'Frost' })
    expect(renamed.ok && renamed.value.titleEn).toBe('Frost')
    expect(await updateContest({ repo })({ actor: admin, id: 'missing', titleEn: 'x' })).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
    expect(await updateContest({ repo })({ actor: admin, id: 'c-closed', titleEn: 'x' })).toEqual({
      ok: false,
      error: { kind: 'conflict', reason: 'already_ended' },
    })
    expect(await updateContest({ repo })({ actor: admin, id: 'c-1', bannerLuminance: 0.9 })).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'bannerLuminance', reason: 'luminance_too_high' },
    })
    expect(
      await updateContest({ repo })({
        actor: admin,
        id: 'c-1',
        startsAt: '2027-01-01T00:00:00Z',
        endsAt: '2027-01-02T00:00:00Z',
      }),
    ).toEqual({ ok: false, error: { kind: 'invalid', field: 'dates', reason: 'duration_out_of_range' } })
    expect(await updateContest({ repo })({ actor: member, id: 'c-1', titleEn: 'x' })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'role' },
    })
    expect(await updateContest({ repo })({ actor: suspendedAdmin, id: 'c-1', titleEn: 'x' })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'suspended' },
    })
  })

  it('US-40.3 locks the criteria and the start of an open contest, and forbids shortening it', async () => {
    const { repo } = makeRepo([
      base({ status: 'open', criteria: { gameVersionId: '0190c6a2-7c1e-7d4a-9b3e-2f5a1c8d9e01' } }),
    ])
    expect(
      await updateContest({ repo })({
        actor: admin,
        id: 'c-1',
        criteria: { gameVersionId: '0190c6a2-7c1e-7d4a-9b3e-2f5a1c8d9e02' },
      }),
    ).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'criteria', reason: 'locked_while_open' },
    })
    expect(await updateContest({ repo })({ actor: admin, id: 'c-1', startsAt: '2026-12-02T00:00:00Z' })).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'startsAt', reason: 'locked_while_open' },
    })
    expect(await updateContest({ repo })({ actor: admin, id: 'c-1', blindVote: true })).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'blindVote', reason: 'locked_while_open' },
    })
    expect(await updateContest({ repo })({ actor: admin, id: 'c-1', endsAt: '2026-12-10T00:00:00Z' })).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'endsAt', reason: 'cannot_shorten_open_contest' },
    })
    expect(await updateContest({ repo })({ actor: admin, id: 'c-1', bannerLuminance: 0.9 })).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'bannerLuminance', reason: 'luminance_too_high' },
    })
  })

  it('US-40.3 returns not_found when the repository loses the contest during the update', async () => {
    const { repo, store } = makeRepo([base({ status: 'draft' })])
    repo.update = async () => {
      store.clear()
      return null
    }
    expect(await updateContest({ repo })({ actor: admin, id: 'c-1', titleEn: 'x' })).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
  })

  it('US-46.1 cancels a contest for an admin, notifies its participants, and refuses the rest', async () => {
    events.length = 0
    const { repo } = makeRepo([base({ status: 'open' })])
    const res = await cancelContest({ uow: uowOf(repo), clock })({
      actor: admin,
      id: 'c-1',
      reason: 'Bug in the rules',
    })
    expect(res.ok && res.value.status).toBe('cancelled')
    expect(events).toHaveLength(2)
    expect(await cancelContest({ uow: uowOf(repo), clock })({ actor: member, id: 'c-1', reason: 'nope' })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'role' },
    })
    expect(
      await cancelContest({ uow: uowOf(repo), clock })({ actor: suspendedAdmin, id: 'c-1', reason: 'nope' }),
    ).toEqual({ ok: false, error: { kind: 'forbidden', reason: 'suspended' } })
  })

  it('US-46.1 refuses to cancel a contest that cannot be cancelled', async () => {
    const { repo } = makeRepo([base({ status: 'closed' })])
    expect(await cancelContest({ uow: uowOf(repo), clock })({ actor: admin, id: 'c-1', reason: 'too late' })).toEqual({
      ok: false,
      error: { kind: 'conflict', reason: 'cannot_cancel' },
    })
  })

  it('US-40.4 & US-44.4 skips the lifecycle when the feature is off', async () => {
    const { repo } = makeRepo([base({ status: 'scheduled' })])
    const res = await runContestLifecycle({ uow: uowOf(repo), clock, enabled: async () => false })()
    expect(res).toEqual({ transitions: 0 })
  })

  it('US-44.1–US-44.4 walks a contest from scheduled to closed, with the notifications of each step', async () => {
    events.length = 0
    const { repo, store } = makeRepo([base({ status: 'scheduled', startsAt: new Date('2026-12-10T00:00:00Z') })])
    const run = runContestLifecycle({ uow: uowOf(repo), clock, enabled: async () => true })
    // Start passed: scheduled → open, subscribers notified
    expect(await run()).toEqual({ transitions: 1 })
    expect(store.get('c-1')!.status).toBe('open')
    expect(events.length).toBe(1)
    // Ended with enough entries (12 ≥ 10): open → judging with a 48 h judging window
    expect(await run()).toEqual({ transitions: 1 })
    expect(store.get('c-1')!.status).toBe('judging')
    // Judging over: judging → closed, participants notified
    store.get('c-1')!.judgingEndsAt = new Date('2026-12-15T00:00:00Z')
    expect(await run()).toEqual({ transitions: 1 })
    expect(store.get('c-1')!.status).toBe('closed')
  })

  it('US-44.2 extends an open contest once when it ended with too few entries', async () => {
    events.length = 0
    const { repo, store } = makeRepo([base({ status: 'open', entriesCount: 5 })])
    const run = runContestLifecycle({ uow: uowOf(repo), clock, enabled: async () => true })
    expect(await run()).toEqual({ transitions: 1 })
    expect(store.get('c-1')!.extendedOnce).toBe(true)
    expect(events.length).toBe(1)
  })

  it('US-44.3 closes without podium when still too few entries after the extension', async () => {
    const { repo, store } = makeRepo([base({ status: 'open', entriesCount: 1, extendedOnce: true })])
    const run = runContestLifecycle({ uow: uowOf(repo), clock, enabled: async () => true })
    expect(await run()).toEqual({ transitions: 1 })
    expect(store.get('c-1')!.status).toBe('closed')
  })

  it('US-44.4 ignores a transition that another run already applied', async () => {
    const { repo, store } = makeRepo([
      base({ status: 'open', entriesCount: 12, endsAt: new Date('2026-12-10T00:00:00Z') }),
    ])
    // Another run already moved it: the conditional update refuses, nothing is counted
    repo.transitionJudging = async () => false
    const run = runContestLifecycle({ uow: uowOf(repo), clock, enabled: async () => true })
    expect(await run()).toEqual({ transitions: 0 })
    expect(store.get('c-1')!.status).toBe('open')
  })
})
