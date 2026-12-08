import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import { notSanctioned, requireRole, type Actor, type PolicyDenial } from '../../identity'

export const APPEAL_MIN_LENGTH = 20
export const APPEAL_MAX_LENGTH = 2000
export const APPEAL_WINDOW_MONTHS = 6

export type AppealError =
  | PolicyDenial
  | { kind: 'forbidden'; reason: 'same_moderator' }
  | { kind: 'not_found' }
  | { kind: 'invalid'; field: string; reason: string }
  | { kind: 'conflict'; reason: string }

export interface AppealDecisionTarget {
  id: string
  targetType: string
  targetId: string
  ownerId: string | null
  moderatorId: string | null
  createdAt: Date
}

export interface StoredAppeal {
  id: string
  decisionId: string
  userId: string
  message: string
  status: 'pending' | 'upheld' | 'overturned'
  createdAt: Date
}

export interface AppealsRepository {
  findDecision(decisionId: string): Promise<AppealDecisionTarget | null>
  findByDecision(decisionId: string): Promise<StoredAppeal | null>
  findById(id: string): Promise<(StoredAppeal & { moderatorId: string | null }) | null>
  listPending(): Promise<StoredAppeal[]>
  create(input: { decisionId: string; userId: string; message: string }): Promise<StoredAppeal>
  resolve(
    id: string,
    input: { outcome: 'upheld' | 'overturned'; handledBy: string; reason: string; at: Date },
  ): Promise<boolean>
}

function sixMonthsAgo(now: Date): Date {
  const limit = new Date(now)
  limit.setUTCMonth(limit.getUTCMonth() - APPEAL_WINDOW_MONTHS)
  return limit
}

/** US-52.5: author submits one appeal within 6 months, 20-2000 chars. */
export const submitAppeal =
  (deps: { repo: AppealsRepository; clock: Clock }) =>
  async (cmd: { actor: Actor; decisionId: string; message: string }): Promise<Result<StoredAppeal, AppealError>> => {
    const trimmed = cmd.message.trim()
    if (trimmed.length < APPEAL_MIN_LENGTH || trimmed.length > APPEAL_MAX_LENGTH) {
      return err({ kind: 'invalid', field: 'message', reason: 'length' })
    }
    const decision = await deps.repo.findDecision(cmd.decisionId)
    if (!decision || decision.ownerId !== cmd.actor.id) {
      return err({ kind: 'not_found' })
    }
    if (decision.createdAt < sixMonthsAgo(deps.clock.now())) {
      return err({ kind: 'invalid', field: 'decisionId', reason: 'window_expired' })
    }
    if (await deps.repo.findByDecision(cmd.decisionId)) {
      return err({ kind: 'conflict', reason: 'already_appealed' })
    }
    return ok(await deps.repo.create({ decisionId: cmd.decisionId, userId: cmd.actor.id, message: trimmed }))
  }

export const listPendingAppeals =
  (deps: { repo: AppealsRepository }) =>
  async (cmd: { actor: Actor }): Promise<Result<StoredAppeal[], AppealError>> => {
    const mod = requireRole(cmd.actor, 'moderator')
    if (!mod.ok) return mod
    return ok(await deps.repo.listPending())
  }

/** US-52.4: moderator resolves an appeal, never the moderator who took the initial decision. */
export const resolveAppeal =
  (deps: { uow: UnitOfWork<AppealsRepository>; clock: Clock }) =>
  async (cmd: {
    actor: Actor
    appealId: string
    outcome: 'upheld' | 'overturned'
    reason: string
  }): Promise<Result<void, AppealError>> => {
    const mod = requireRole(cmd.actor, 'moderator')
    if (!mod.ok) return mod
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active

    return deps.uow.run(async (repo, publish) => {
      const appeal = await repo.findById(cmd.appealId)
      if (!appeal) return err({ kind: 'not_found' })
      if (appeal.status !== 'pending') return err({ kind: 'conflict', reason: 'already_resolved' })
      if (appeal.moderatorId && appeal.moderatorId === cmd.actor.id) {
        return err({ kind: 'forbidden', reason: 'same_moderator' })
      }
      await repo.resolve(cmd.appealId, {
        outcome: cmd.outcome,
        handledBy: cmd.actor.id,
        reason: cmd.reason,
        at: deps.clock.now(),
      })
      publish({
        topic: 'notifications',
        payload: {
          type: 'moderation',
          userId: appeal.userId,
          outcome: cmd.outcome === 'overturned' ? 'published' : 'rejected',
        },
      })
      return ok(undefined)
    })
  }
