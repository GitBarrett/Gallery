import type { Decision, ModerationRule } from '../../../../shared/domain/moderation'
import type { ReportTarget } from '../../../../shared/domain/reports'
import type { SocialPlatform } from '../../../../shared/domain/social-links'
import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { DomainEvent, UnitOfWork } from '../../../platform/unit-of-work'
import { requireRole, type Actor } from '../../identity'
import type { CaptureImages, ModerationQueueRepository, QueueItem } from './ports'
import type { ModerationError } from './reports'

export const QUEUE_SIZE = 100

type Moderator = Pick<Actor, 'id' | 'role' | 'mfaVerified'>

/** The queue (US-52.1): moderators after the TOTP, oldest first. */
export const listModerationQueue =
  (deps: { repo: ModerationQueueRepository }) =>
  async (cmd: { actor: Moderator }): Promise<Result<QueueItem[], ModerationError>> => {
    const allowed = requireRole(cmd.actor, 'moderator')
    if (!allowed.ok) return allowed
    return ok(await deps.repo.listQueue(QUEUE_SIZE))
  }

export type DecisionCommand = {
  actor: Moderator
  targetType: ReportTarget
  targetId: string
  decision: Decision
  reason: string
  rule: ModerationRule
}

const NEXT = {
  photo: { published: 'published', hidden: 'hidden', rejected: 'rejected' },
  comment: { published: 'visible', hidden: 'hidden' },
  profile: { dismissed: null },
} as const satisfies Record<ReportTarget, Record<string, string | null>>

type Next = 'published' | 'hidden' | 'rejected' | 'visible' | null
type PhotoStatus = 'published' | 'hidden' | 'rejected'
type CommentStatus = 'visible' | 'hidden'

/** A rejected capture comes back through the undo of T-51c, which may have to rebuild its variants. */
const UNDO_ONLY = new Set(['rejected'])

type Target = { authorId: string; status: string; photoId: string | null }
type Publish = (event: DomainEvent) => void

/** The new status, in the transaction: a status change and its journal row, the target's reports closed. */
async function apply(repo: ModerationQueueRepository, cmd: DecisionCommand, target: Target, next: Next, now: Date) {
  const changed = next !== null && next !== target.status
  if (changed && cmd.targetType === 'photo') await repo.setPhotoStatus(cmd.targetId, next as PhotoStatus, now)
  if (changed && cmd.targetType === 'comment') await repo.setCommentStatus(cmd.targetId, next as CommentStatus)
  await repo.resolveReports(cmd.targetType, cmd.targetId, now)
  await repo.writeAudit({
    actorId: cmd.actor.id,
    action: 'moderation.decision',
    targetType: cmd.targetType,
    targetId: cmd.targetId,
    before: { status: target.status },
    after: { status: next ?? target.status, decision: cmd.decision, reason: cmd.reason, rule: cmd.rule },
  })
  return changed
}

/** The author learns the decision, its reason, its rule and that a person took it (Digital Services Act). */
async function notifyAuthor(
  repo: ModerationQueueRepository,
  publish: Publish,
  cmd: DecisionCommand,
  target: Target,
  next: Next,
) {
  const photo = cmd.targetType === 'photo'
  const subject = photo ? { photoId: cmd.targetId } : { photoId: target.photoId, commentId: cmd.targetId }
  const outcome = next === 'visible' ? 'published' : next
  publish({
    topic: 'notifications',
    payload: {
      type: 'moderation',
      userId: target.authorId,
      ...subject,
      outcome,
      reason: cmd.reason,
      rule: cmd.rule,
      automated: false,
    },
  })
  // US-71.3 (Q103): a first capture published by a moderator is explained like one the processing publishes
  if (photo && next === 'published' && (await repo.publishedCount(target.authorId)) === 1)
    publish({
      topic: 'notifications',
      payload: { type: 'quality', userId: target.authorId, photoId: cmd.targetId, quality: 'poor' },
    })
}

/** After the commit, every time: the moves do nothing when already done, so deciding again repairs a failed one. */
async function moveImages(images: CaptureImages, cmd: DecisionCommand, next: Next) {
  if (cmd.targetType !== 'photo') return
  if (next === 'published') await images.restore(cmd.targetId)
  if (next === 'hidden') await images.hide(cmd.targetId)
  if (next === 'rejected') await images.remove(cmd.targetId)
}

/**
 * A reasoned decision (US-52.2, Digital Services Act): the capture or comment takes its new status, its images move
 * (hidden or removed: to `trash/` and purged; published again: back), its open reports are closed, the decision is
 * journaled (US-58.1) and its author notified with the reason, the rule, « not automated » and the appeal by email.
 * Confirming a status (a reported capture kept online) only closes the reports; a profile's reports are dismissed.
 */
export const decideModeration =
  (deps: { uow: UnitOfWork<ModerationQueueRepository>; images: CaptureImages; clock: Clock }) =>
  async (cmd: DecisionCommand): Promise<Result<void, ModerationError>> => {
    const allowed = requireRole(cmd.actor, 'moderator')
    if (!allowed.ok) return allowed
    const next: Next | undefined = (NEXT[cmd.targetType] as Record<string, Next>)[cmd.decision]
    if (next === undefined) return err({ kind: 'invalid', field: 'decision', reason: 'target' })
    const now = deps.clock.now()
    const decided = await deps.uow.run<Result<void, ModerationError>>(async (repo, publish) => {
      const target = await repo.findTarget(cmd.targetType, cmd.targetId)
      if (!target) return err({ kind: 'not_found' })
      if (cmd.targetType === 'photo' && UNDO_ONLY.has(target.status) && next !== target.status)
        return err({ kind: 'conflict', reason: 'undo_required' })
      if (await apply(repo, cmd, target, next, now)) await notifyAuthor(repo, publish, cmd, target, next)
      return ok(undefined)
    })
    if (decided.ok) await moveImages(deps.images, cmd, next)
    return decided
  }

/**
 * A capture found from an email appeal (US-52.6): its status, its author and the raw scores of the automatic
 * moderation; not found when it is gone.
 */
export const inspectCapture =
  (deps: { repo: ModerationQueueRepository }) =>
  async (cmd: { actor: Moderator; photoId: string }): Promise<Result<QueueItem, ModerationError>> => {
    const allowed = requireRole(cmd.actor, 'moderator')
    if (!allowed.ok) return allowed
    const capture = await deps.repo.findCapture(cmd.photoId)
    return capture ? ok(capture) : err({ kind: 'not_found' })
  }

/**
 * Undo of the removal of a capture, automatic or by a moderator (US-52.6): published again, journaled, its author told
 * why; its files come back from `trash/` through the `photo-process` queue, which also writes again the variants an
 * automatic rejection deleted. Refused once `trash/` was purged (30 days).
 * shortcut: the capture is published before its files are back (seconds of missing images); a `restoring` status if
 * it shows
 */
export const undoDecision =
  (deps: { uow: UnitOfWork<ModerationQueueRepository>; images: Pick<CaptureImages, 'restorable'>; clock: Clock }) =>
  async (cmd: Omit<DecisionCommand, 'targetType' | 'targetId' | 'decision'> & { photoId: string }) => {
    const allowed = requireRole(cmd.actor, 'moderator')
    if (!allowed.ok) return allowed
    const decision: DecisionCommand = { ...cmd, targetType: 'photo', targetId: cmd.photoId, decision: 'published' }
    const now = deps.clock.now()
    return deps.uow.run<Result<void, ModerationError>>(async (repo, publish) => {
      const target = await repo.findTarget('photo', cmd.photoId)
      if (!target) return err({ kind: 'not_found' })
      if (target.status !== 'rejected') return err({ kind: 'conflict', reason: 'not_removed' })
      if (!(await deps.images.restorable(cmd.photoId))) return err({ kind: 'conflict', reason: 'trash_purged' })
      await repo.setPhotoStatus(cmd.photoId, 'published', now)
      await repo.resolveReports('photo', cmd.photoId, now)
      await repo.writeAudit({
        actorId: cmd.actor.id,
        action: 'moderation.undo',
        targetType: 'photo',
        targetId: cmd.photoId,
        before: { status: target.status },
        after: { status: 'published', reason: cmd.reason, rule: cmd.rule },
      })
      await notifyAuthor(repo, publish, decision, target, 'published')
      publish({ topic: 'photo-process', payload: { kind: 'restore', photoId: cmd.photoId } })
      return ok(undefined)
    })
  }

/**
 * A social link judged abusive is removed from a profile (US-82.6): journaled with its handle, the member told the
 * reason, the rule and the appeal; the reports of the profile stay open (the moderator dismisses them, or sanctions).
 */
export const removeAbusiveLink =
  (deps: { uow: UnitOfWork<ModerationQueueRepository> }) =>
  async (
    cmd: Omit<DecisionCommand, 'targetType' | 'targetId' | 'decision'> & { userId: string; platform: SocialPlatform },
  ): Promise<Result<void, ModerationError>> => {
    const allowed = requireRole(cmd.actor, 'moderator')
    if (!allowed.ok) return allowed
    return deps.uow.run<Result<void, ModerationError>>(async (repo, publish) => {
      const handle = await repo.removeSocialLink(cmd.userId, cmd.platform)
      if (handle === null) return err({ kind: 'not_found' })
      await repo.writeAudit({
        actorId: cmd.actor.id,
        action: 'moderation.social_link_removed',
        targetType: 'profile',
        targetId: cmd.userId,
        before: { platform: cmd.platform, handle },
        after: { reason: cmd.reason, rule: cmd.rule },
      })
      publish({
        topic: 'notifications',
        payload: {
          type: 'moderation',
          userId: cmd.userId,
          outcome: 'link_removed',
          platform: cmd.platform,
          reason: cmd.reason,
          rule: cmd.rule,
          automated: false,
        },
      })
      return ok(undefined)
    })
  }
