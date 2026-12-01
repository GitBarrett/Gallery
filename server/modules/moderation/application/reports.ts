import type { ReportReason, ReportTarget } from '../../../../shared/domain/reports'
import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { RateLimiter, RateLimitRule } from '../../../platform/rate-limiter'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import { notSanctioned, requireVerified, type Actor, type PolicyDenial } from '../../identity'
import { isEligibleReporter } from '../domain/reports'
import type { CaptureImages, ReportsRepository } from './ports'

// 08-securite.md § 8: 20 reports per 24 hours per account.
export const REPORTS_PER_DAY: RateLimitRule = { name: 'reports', limit: 20, windowSeconds: 86_400 }

export type ModerationError =
  | PolicyDenial
  | { kind: 'rate_limited'; retryAfterSeconds: number }
  | { kind: 'invalid'; field: string; reason: string }
  | { kind: 'conflict'; reason: string }

type Deps = {
  uow: UnitOfWork<ReportsRepository>
  limiter: RateLimiter
  clock: Clock
  reportsToHide: () => Promise<number>
  images: Pick<CaptureImages, 'hide'>
}

/**
 * Records a content or profile report (US-51.1–4, 08-securite.md annexe B):
 * verified and active members only, 403 on own content, duplicate ignored, rate-limited at 20/24h,
 * auto-hides after `moderation.reportsToHide` eligible reports (verified > 7 days, active).
 */
export const reportContent =
  (deps: Deps) =>
  async (cmd: {
    actor: Actor
    targetType: ReportTarget
    targetId: string
    reason: ReportReason
    comment?: string
  }): Promise<Result<{ recorded: boolean; hidden: boolean }, ModerationError>> => {
    const verified = requireVerified(cmd.actor)
    if (!verified.ok) return verified
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active

    const limit = await deps.limiter.consume(REPORTS_PER_DAY, cmd.actor.id)
    if (!limit.allowed) return err({ kind: 'rate_limited', retryAfterSeconds: limit.retryAfterSeconds })

    const threshold = await deps.reportsToHide()
    const now = deps.clock.now()
    const result = await deps.uow.run<Result<{ recorded: boolean; hidden: boolean }, ModerationError>>(async (repo) => {
      const target = await repo.findTarget(cmd.targetType, cmd.targetId)
      if (!target) return err({ kind: 'not_found' })
      if (target.ownerId === cmd.actor.id) return err({ kind: 'forbidden', reason: 'owner' })

      const reporter = await repo.findReporter(cmd.actor.id)
      const eligible = reporter ? isEligibleReporter(reporter, now) : false
      const inserted = await repo.createReport({
        reporterId: cmd.actor.id,
        targetType: cmd.targetType,
        targetId: cmd.targetId,
        reason: cmd.reason,
        comment: cmd.comment ?? null,
        eligible,
      })
      if (!inserted) return ok({ recorded: false, hidden: false })

      const shouldHide = eligible && (await repo.countEligibleReports(cmd.targetType, cmd.targetId)) >= threshold
      if (shouldHide) await repo.hideTarget(cmd.targetType, cmd.targetId)
      return ok({ recorded: true, hidden: shouldHide })
    })
    // After the commit: a hidden capture's images leave the edge cache and go to trash/ (03 § Pipeline image 6)
    if (result.ok && result.value.hidden && cmd.targetType === 'photo') await deps.images.hide(cmd.targetId)
    return result
  }
