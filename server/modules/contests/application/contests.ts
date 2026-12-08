import type { ContestCriteria, ContestSummary } from '../../../../shared/contracts/contests'
import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { DomainEvent, UnitOfWork } from '../../../platform/unit-of-work'
import { notSanctioned, requireRole, type Actor, type PolicyDenial } from '../../identity'
import {
  nextLifecycleStep,
  validateContestCreation,
  validateOpenContestUpdate,
  type LifecycleTransition,
} from '../domain/lifecycle'
import type { ContestsRepository, StoredContest } from './ports'

export type ContestError =
  | PolicyDenial
  | { kind: 'not_found' }
  | { kind: 'invalid'; field: string; reason: string }
  | { kind: 'conflict'; reason: string }

export const toContestSummary = (c: StoredContest): ContestSummary => ({
  id: c.id,
  slug: c.slug,
  titleEn: c.titleEn,
  titleFr: c.titleFr,
  descriptionEn: c.descriptionEn,
  descriptionFr: c.descriptionFr,
  theme: c.theme,
  bannerPhotoId: c.bannerPhotoId,
  blindVote: c.blindVote,
  status: c.status,
  startsAt: c.startsAt.toISOString(),
  endsAt: c.endsAt.toISOString(),
  extendedOnce: c.extendedOnce,
  judgingEndsAt: c.judgingEndsAt?.toISOString() ?? null,
  closedAt: c.closedAt?.toISOString() ?? null,
  cancelledAt: c.cancelledAt?.toISOString() ?? null,
  cancelReason: c.cancelReason,
  entriesCount: c.entriesCount,
  winner: c.winner ?? null,
})

export const listAdminContests =
  (deps: { repo: ContestsRepository }) =>
  async (cmd: { actor: Actor }): Promise<Result<ContestSummary[], ContestError>> => {
    const admin = requireRole(cmd.actor, 'admin')
    if (!admin.ok) return admin
    return ok((await deps.repo.listAll()).map(toContestSummary))
  }

export const listPublicContests = (deps: { repo: ContestsRepository }) => async (): Promise<ContestSummary[]> =>
  (await deps.repo.listPublic()).map(toContestSummary)

export const getPublicContest =
  (deps: { repo: ContestsRepository }) =>
  async (query: { slug: string }): Promise<Result<ContestSummary, ContestError>> => {
    const found = await deps.repo.findBySlug(query.slug)
    if (!found || found.status === 'draft') return err({ kind: 'not_found' })
    return ok(toContestSummary(found))
  }

export const getContestWinnerForPhoto =
  (deps: { repo: ContestsRepository }) =>
  async (query: {
    photoId: string
  }): Promise<{ contest: { slug: string; titleEn: string; titleFr: string } | null }> => ({
    contest: await deps.repo.findWinnerContestByPhoto(query.photoId),
  })

/** US-40.1, US-40.2, US-40.5: admin creates a contest in `draft`. */
export const createContest =
  (deps: { repo: ContestsRepository }) =>
  async (cmd: {
    actor: Actor
    slug: string
    titleEn: string
    titleFr: string
    descriptionEn: string
    descriptionFr: string
    theme: string
    bannerPhotoId?: string | null
    bannerLuminance?: number | null
    criteria?: ContestCriteria
    blindVote?: boolean
    startsAt: string
    endsAt: string
  }): Promise<Result<ContestSummary, ContestError>> => {
    const admin = requireRole(cmd.actor, 'admin')
    if (!admin.ok) return admin
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active

    const startsAt = new Date(cmd.startsAt)
    const endsAt = new Date(cmd.endsAt)
    const bad = validateContestCreation({ startsAt, endsAt, bannerLuminance: cmd.bannerLuminance })
    if (bad) return err({ kind: 'invalid', ...bad })

    if (await deps.repo.findBySlug(cmd.slug)) {
      return err({ kind: 'conflict', reason: 'slug_taken' })
    }
    const created = await deps.repo.create({
      slug: cmd.slug,
      titleEn: cmd.titleEn,
      titleFr: cmd.titleFr,
      descriptionEn: cmd.descriptionEn,
      descriptionFr: cmd.descriptionFr,
      theme: cmd.theme,
      bannerPhotoId: cmd.bannerPhotoId ?? null,
      bannerLuminance: cmd.bannerLuminance ?? null,
      criteria: cmd.criteria ?? {},
      blindVote: cmd.blindVote ?? false,
      startsAt,
      endsAt,
      createdBy: cmd.actor.id,
    })
    return ok(toContestSummary(created))
  }

/** US-40.1: publishes a `draft` contest into `scheduled`. */
export const publishContest =
  (deps: { repo: ContestsRepository }) =>
  async (cmd: { actor: Actor; id: string }): Promise<Result<ContestSummary, ContestError>> => {
    const admin = requireRole(cmd.actor, 'admin')
    if (!admin.ok) return admin
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active
    const updated = await deps.repo.publish(cmd.id)
    if (!updated) return err({ kind: 'conflict', reason: 'not_draft' })
    return ok(toContestSummary(updated))
  }

function validateContestPatch(
  existing: StoredContest,
  patch: {
    startsAt?: Date
    endsAt?: Date
    criteria?: ContestCriteria
    blindVote?: boolean
    bannerLuminance?: number | null
  },
): { field: string; reason: string } | null {
  if (existing.status === 'open') {
    return validateOpenContestUpdate(existing, patch)
  }
  if (patch.startsAt || patch.endsAt || patch.bannerLuminance !== undefined) {
    return validateContestCreation({
      startsAt: patch.startsAt ?? existing.startsAt,
      endsAt: patch.endsAt ?? existing.endsAt,
      bannerLuminance: patch.bannerLuminance !== undefined ? patch.bannerLuminance : existing.bannerLuminance,
    })
  }
  return null
}

/** US-40.3: edits a contest; when `open`, locks criteria/startsAt/blindVote and forbids shortening endsAt. */
export const updateContest =
  (deps: { repo: ContestsRepository }) =>
  async (cmd: {
    actor: Actor
    id: string
    titleEn?: string
    titleFr?: string
    descriptionEn?: string
    descriptionFr?: string
    theme?: string
    bannerPhotoId?: string | null
    bannerLuminance?: number | null
    criteria?: ContestCriteria
    blindVote?: boolean
    startsAt?: string
    endsAt?: string
  }): Promise<Result<ContestSummary, ContestError>> => {
    const admin = requireRole(cmd.actor, 'admin')
    if (!admin.ok) return admin
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active

    const existing = await deps.repo.findById(cmd.id)
    if (!existing) return err({ kind: 'not_found' })
    if (existing.status === 'closed' || existing.status === 'cancelled') {
      return err({ kind: 'conflict', reason: 'already_ended' })
    }

    const startsAt = cmd.startsAt ? new Date(cmd.startsAt) : undefined
    const endsAt = cmd.endsAt ? new Date(cmd.endsAt) : undefined
    const bad = validateContestPatch(existing, {
      startsAt,
      endsAt,
      criteria: cmd.criteria,
      blindVote: cmd.blindVote,
      bannerLuminance: cmd.bannerLuminance,
    })
    if (bad) return err({ kind: 'invalid', ...bad })

    const updated = await deps.repo.update(cmd.id, {
      titleEn: cmd.titleEn,
      titleFr: cmd.titleFr,
      descriptionEn: cmd.descriptionEn,
      descriptionFr: cmd.descriptionFr,
      theme: cmd.theme,
      bannerPhotoId: cmd.bannerPhotoId,
      bannerLuminance: cmd.bannerLuminance,
      criteria: cmd.criteria,
      blindVote: cmd.blindVote,
      startsAt,
      endsAt,
    })
    if (!updated) return err({ kind: 'not_found' })
    return ok(toContestSummary(updated))
  }

/** US-46.1: admin cancels a non-closed contest with a reason, releasing entries and notifying participants. */
export const cancelContest =
  (deps: { uow: UnitOfWork<ContestsRepository>; clock: Clock }) =>
  async (cmd: { actor: Actor; id: string; reason: string }): Promise<Result<ContestSummary, ContestError>> => {
    const admin = requireRole(cmd.actor, 'admin')
    if (!admin.ok) return admin
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active

    return deps.uow.run(async (repo, publish) => {
      const result = await repo.cancel(cmd.id, cmd.reason, deps.clock.now())
      if (!result) return err({ kind: 'conflict', reason: 'cannot_cancel' })
      for (const userId of result.participantIds) {
        publish({
          topic: 'notifications',
          payload: { type: 'contest', userId, contestId: result.contest.id, event: 'disqualified' },
        })
      }
      return ok(toContestSummary(result.contest))
    })
  }

async function applyTransition(
  repo: ContestsRepository,
  publish: (event: DomainEvent) => void,
  contestId: string,
  step: LifecycleTransition,
): Promise<boolean> {
  if (step.action === 'open') {
    if (!(await repo.transitionOpen(contestId))) return false
    for (const userId of await repo.contestSubscriberIds()) {
      publish({ topic: 'notifications', payload: { type: 'contest', userId, contestId, event: 'opened' } })
    }
    return true
  }
  if (step.action === 'extend') {
    const res = await repo.transitionExtend(contestId, step.newEndsAt)
    if (!res.applied) return false
    for (const userId of res.participantIds) {
      publish({ topic: 'notifications', payload: { type: 'contest', userId, contestId, event: 'extended' } })
    }
    return true
  }
  if (step.action === 'start_judging') {
    return repo.transitionJudging(contestId, step.judgingEndsAt)
  }
  const res = await repo.transitionClose(contestId, step.closedAt)
  if (!res.applied) return false
  for (const userId of res.participantIds) {
    publish({ topic: 'notifications', payload: { type: 'contest', userId, contestId, event: 'results' } })
  }
  return true
}

/** Cron: advances contest lifecycle atomically & idempotently (US-40.4, US-44.1–US-44.4). */
export const runContestLifecycle =
  (deps: { uow: UnitOfWork<ContestsRepository>; clock: Clock; enabled: () => Promise<boolean> }) =>
  async (): Promise<{ transitions: number }> => {
    if (!(await deps.enabled())) return { transitions: 0 }
    const now = deps.clock.now()
    let transitions = 0

    await deps.uow.run(async (repo, publish) => {
      const pending = await repo.listPendingLifecycle()
      for (const contest of pending) {
        const step = nextLifecycleStep(contest, contest.entriesCount, now)
        if (step && (await applyTransition(repo, publish, contest.id, step))) {
          transitions += 1
        }
      }
    })

    return { transitions }
  }
