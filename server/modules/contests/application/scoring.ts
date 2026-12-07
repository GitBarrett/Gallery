import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import { notSanctioned, requireRole, type Actor } from '../../identity'
import {
  contestIpHash,
  evaluateEntrySignals,
  rankContestEntries,
  SIGNAL_RETENTION_DAYS,
  TWO_STRIKE_BAN_DAYS,
} from '../domain/scoring'
import type { ContestError } from './contests'
import type { ContestScoringRepository } from './ports'

const DAY_MS = 24 * 60 * 60_000

/** Records a like signal only if `photoId` is an active entry in an open contest (T-64c). */
export const recordContestLikeSignal =
  (deps: { repo: ContestScoringRepository; contestIpKey: string; enabled: () => Promise<boolean> }) =>
  async (cmd: { photoId: string; userId: string; ip: string }): Promise<void> => {
    if (!(await deps.enabled())) return
    const target = await deps.repo.findOpenEntryForPhoto(cmd.photoId)
    if (!target) return
    const ipHash = contestIpHash(cmd.ip, target.contestId, deps.contestIpKey)
    await deps.repo.upsertLikeSignal({
      contestId: target.contestId,
      entryId: target.entryId,
      userId: cmd.userId,
      ipHash,
    })
  }

/** Cron (every 5 min): recalculates live scores, cheat alerts, and purges signals > 30d after close (US-42, US-43). */
export const recomputeContestScores =
  (deps: { repo: ContestScoringRepository; clock: Clock; enabled: () => Promise<boolean> }) =>
  async (): Promise<{ updatedEntries: number }> => {
    if (!(await deps.enabled())) return { updatedEntries: 0 }
    const now = deps.clock.now()
    const openContests = await deps.repo.listOpenContestsWithEntries()
    let updatedEntries = 0

    for (const contest of openContests) {
      const evaluated = await Promise.all(
        contest.entries.map(async (entry) => {
          const signals = await deps.repo.listEntrySignals(entry.id)
          const { score, cheatAlert } = evaluateEntrySignals({
            contestStartsAt: contest.startsAt,
            now,
            signals,
          })
          return { ...entry, score, cheatAlert }
        }),
      )
      const ranked = rankContestEntries(evaluated)
      await deps.repo.saveEntryScores(
        ranked.map((r) => ({ id: r.id, score: r.score, rank: r.rank, cheatAlert: r.cheatAlert })),
      )
      updatedEntries += ranked.length
    }

    const purgeCutoff = new Date(now.getTime() - SIGNAL_RETENTION_DAYS * DAY_MS)
    await deps.repo.purgeClosedSignalsBefore(purgeCutoff)
    return { updatedEntries }
  }

/** US-43.2 & US-43.3: moderator disqualifies an entry with reason; 2 strikes -> 90-day contest ban. */
export const disqualifyContestEntry =
  (deps: { uow: UnitOfWork<ContestScoringRepository>; clock: Clock }) =>
  async (cmd: {
    actor: Actor
    contestId: string
    entryId: string
    reason: string
  }): Promise<Result<void, ContestError>> => {
    const mod = requireRole(cmd.actor, 'moderator')
    if (!mod.ok) return mod
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active

    return deps.uow.run(async (repo, publish) => {
      const disqualified = await repo.disqualifyEntry(cmd.contestId, cmd.entryId, cmd.reason)
      if (!disqualified) return err({ kind: 'not_found' })

      publish({
        topic: 'notifications',
        payload: {
          type: 'contest',
          userId: disqualified.userId,
          contestId: cmd.contestId,
          event: 'disqualified',
        },
      })

      const strikes = await repo.countDisqualifications(disqualified.userId)
      if (strikes >= 2) {
        const until = new Date(deps.clock.now().getTime() + TWO_STRIKE_BAN_DAYS * DAY_MS)
        await repo.setContestBanUntil(disqualified.userId, until)
      }
      return ok(undefined)
    })
  }
