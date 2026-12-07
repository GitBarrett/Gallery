import { describe, expect, it } from 'vitest'
import { fixedClock } from '../../../../tests/fakes/fixed-clock'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import type { Actor } from '../../identity'
import { resolveAppeal, submitAppeal, type AppealsRepository, type StoredAppeal } from './appeals'

const author: Actor = {
  id: 'u-author',
  username: 'Kaelys',
  role: 'user',
  status: 'active',
  emailVerified: true,
  mfaVerified: false,
  avatar: null,
  reauthAt: null,
}
const mod1: Actor = { ...author, id: 'mod-1', role: 'moderator', mfaVerified: true }
const mod2: Actor = { ...author, id: 'mod-2', role: 'moderator', mfaVerified: true }

describe('appeals (T-71, US-52.4-5)', () => {
  it('US-52.5 allows one appeal within 6 months and rejects duplicates or expired decisions', async () => {
    let stored: StoredAppeal | null = null
    const repo: AppealsRepository = {
      findDecision: async (id) => ({
        id,
        targetType: 'photo',
        targetId: 'p-1',
        ownerId: 'u-author',
        moderatorId: 'mod-1',
        createdAt: new Date('2026-10-01T00:00:00Z'),
      }),
      findByDecision: async () => stored,
      findById: async () => (stored ? { ...stored, moderatorId: 'mod-1' } : null),
      listPending: async () => (stored ? [stored] : []),
      create: async (input) => {
        stored = { id: 'app-1', ...input, status: 'pending', createdAt: new Date('2026-12-07T00:00:00Z') }
        return stored
      },
      resolve: async () => true,
    }

    const run = submitAppeal({ repo, clock: fixedClock('2026-12-07T00:00:00Z') })
    const first = await run({
      actor: author,
      decisionId: 'dec-1',
      message: 'This capture respects all rules and was wrongly hidden.',
    })
    expect(first.ok).toBe(true)

    const duplicate = await run({
      actor: author,
      decisionId: 'dec-1',
      message: 'Trying to submit a second appeal for the same decision.',
    })
    expect(duplicate).toEqual({ ok: false, error: { kind: 'conflict', reason: 'already_appealed' } })

    const expired = await submitAppeal({ repo, clock: fixedClock('2027-06-01T00:00:00Z') })({
      actor: author,
      decisionId: 'dec-1',
      message: 'Appealing after more than six months have passed.',
    })
    expect(expired).toEqual({ ok: false, error: { kind: 'invalid', field: 'decisionId', reason: 'window_expired' } })
  })

  it('US-52.4 forbids the moderator who took the initial decision from resolving the appeal', async () => {
    const appeal: StoredAppeal = {
      id: 'app-1',
      decisionId: 'dec-1',
      userId: 'u-author',
      message: 'Please review my capture again.',
      status: 'pending',
      createdAt: new Date('2026-12-07T00:00:00Z'),
    }
    const repo: AppealsRepository = {
      findDecision: async () => null,
      findByDecision: async () => appeal,
      findById: async () => ({ ...appeal, moderatorId: 'mod-1' }),
      listPending: async () => [appeal],
      create: async () => appeal,
      resolve: async () => true,
    }
    const events: unknown[] = []
    const uow: UnitOfWork<AppealsRepository> = { run: (fn) => fn(repo, (e) => events.push(e)) }
    const run = resolveAppeal({ uow, clock: fixedClock('2026-12-08T00:00:00Z') })

    expect(await run({ actor: mod1, appealId: 'app-1', outcome: 'upheld', reason: 'Confirmed violation' })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'same_moderator' },
    })

    expect(await run({ actor: mod2, appealId: 'app-1', outcome: 'overturned', reason: 'False positive' })).toEqual({
      ok: true,
      value: undefined,
    })
    expect(events).toHaveLength(1)
  })
})
