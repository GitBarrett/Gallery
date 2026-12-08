import { describe, expect, it, vi } from 'vitest'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import type { Actor } from '../../identity'
import { disqualifyContestEntry, recordContestLikeSignal } from './scoring'
import type { ContestScoringRepository } from './ports'

const mod: Actor = {
  id: 'mod-1',
  username: 'Tyrande',
  role: 'moderator',
  status: 'active',
  emailVerified: true,
  mfaVerified: true,
  avatar: null,
  reauthAt: null,
}

describe('contest scoring & disqualification application', () => {
  it('T-64c records like signal only when photo is in an open contest', async () => {
    const upsertLikeSignal = vi.fn(async () => {})
    const repo: ContestScoringRepository = {
      findOpenEntryForPhoto: async (photoId) => (photoId === 'p-open' ? { contestId: 'c-1', entryId: 'e-1' } : null),
      upsertLikeSignal,
      listOpenContestsWithEntries: async () => [],
      listEntrySignals: async () => [],
      saveEntryScores: async () => {},
      purgeClosedSignalsBefore: async () => {},
      disqualifyEntry: async () => null,
      countDisqualifications: async () => 0,
      setContestBanUntil: async () => {},
    }

    const record = recordContestLikeSignal({ repo, contestIpKey: 'key', enabled: async () => true })
    await record({ photoId: 'p-other', userId: 'u-2', ip: '1.2.3.4' })
    expect(upsertLikeSignal).not.toHaveBeenCalled()

    await record({ photoId: 'p-open', userId: 'u-2', ip: '1.2.3.4' })
    expect(upsertLikeSignal).toHaveBeenCalledTimes(1)
  })

  it('US-43.2 & US-43.3 disqualifies entry, notifies author, and applies 90-day ban on 2nd strike', async () => {
    const setContestBanUntil = vi.fn(async () => {})
    const repo: ContestScoringRepository = {
      findOpenEntryForPhoto: async () => null,
      upsertLikeSignal: async () => {},
      listOpenContestsWithEntries: async () => [],
      listEntrySignals: async () => [],
      saveEntryScores: async () => {},
      purgeClosedSignalsBefore: async () => {},
      disqualifyEntry: async () => ({ userId: 'cheater-1' }),
      countDisqualifications: async () => 2,
      setContestBanUntil,
    }
    const events: unknown[] = []
    const uow: UnitOfWork<ContestScoringRepository> = { run: (fn) => fn(repo, (e) => events.push(e)) }
    const now = new Date('2026-12-10T00:00:00Z')

    const res = await disqualifyContestEntry({ uow, clock: { now: () => now } })({
      actor: mod,
      contestId: 'c-1',
      entryId: 'e-1',
      reason: 'Vote manipulation',
    })
    expect(res).toEqual({ ok: true, value: undefined })
    expect(events).toHaveLength(1)
    expect(setContestBanUntil).toHaveBeenCalledWith('cheater-1', new Date('2027-03-10T00:00:00Z'))
  })
})
