import { allowedCategoriesFor, type BugReportCategory } from '../../../../shared/domain/feedback'
import type { Clock } from '../../../platform/clock'
import type { AttemptCounter } from '../../../platform/rate-limiter'
import type { Actor } from '../../identity'
import { BUG_REPORT_SPAM_THRESHOLD, rateLimitPlanFor } from '../domain/rules'
import type { BugReportRepository } from './ports'

export interface BugReportStatus {
  blocked: boolean
  allowedCategories: BugReportCategory[]
  remainingHour: number
  hourlyLimit: number
  retryAfterSeconds?: number
}

/** Eligibility & remaining hourly quota for the bug report form (US-60.2, US-60.3, US-60.8). */
export const getBugReportStatus =
  (deps: {
    repo: BugReportRepository
    limiter: AttemptCounter
    hmac: (value: string) => Promise<string>
    clock: Clock
  }) =>
  async (cmd: { actor: Actor | null; ip: string | undefined }): Promise<BugReportStatus> => {
    const blocked = cmd.actor ? (await deps.repo.countSpamByUser(cmd.actor.id)) >= BUG_REPORT_SPAM_THRESHOLD : false
    const allowedCategories = [...allowedCategoriesFor(cmd.actor)]
    const ipHash = await deps.hmac(cmd.ip ?? 'unknown')
    const createdAt = cmd.actor ? await deps.repo.accountCreatedAt(cmd.actor.id) : null
    const plan = rateLimitPlanFor(cmd.actor, createdAt, ipHash, deps.clock.now())
    const hourly = await deps.limiter.remaining(plan.hourly, plan.subject)
    const daily = plan.daily ? await deps.limiter.remaining(plan.daily, plan.subject) : hourly
    const remainingHour = Math.min(hourly.remaining, daily.remaining)
    const retryAfterSeconds =
      remainingHour > 0 ? undefined : hourly.remaining === 0 ? hourly.retryAfterSeconds : daily.retryAfterSeconds
    return {
      blocked,
      allowedCategories,
      remainingHour,
      hourlyLimit: plan.hourly.limit,
      ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
    }
  }
