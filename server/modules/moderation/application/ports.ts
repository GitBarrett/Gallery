import type { ReportReason, ReportTarget } from '../../../../shared/domain/reports'
import type { ModerationOutcome } from '../domain/decision'

/** What the provider found in an image: its max score over the checked models and its raw answer (US-50.6). */
export interface ModerationScores {
  score: number
  raw: Record<string, unknown>
}

/**
 * Port: the image moderation provider (Sightengine, ADR-005). `title` is only read by the fake, which scores a
 * capture by its title (11-strategie-de-tests.md § Fakes: fixtures named `*_nsfw`). Throws when it does not answer.
 */
export interface ModerationProvider {
  check(image: Uint8Array, context: { title: string | null }): Promise<ModerationScores>
}

export interface AutoDecision {
  /** A capture, or an avatar version (US-07.6); a capture when absent. */
  targetType?: 'photo' | 'avatar'
  targetId: string
  decision: ModerationOutcome
  /** Raw answer, null when the provider did not answer. */
  scores: Record<string, unknown> | null
  reason: string | null
}

/** Port: the decisions history (`moderation_decisions`). */
export interface ModerationDecisionsRepository {
  /** Records the automatic decision of a capture, one per capture: a replay replaces it (US-14.2, US-52.6). */
  recordAuto(decision: AutoDecision): Promise<void>
}

export interface NewReport {
  reporterId: string
  targetType: ReportTarget
  targetId: string
  reason: ReportReason
  comment: string | null
  /** The reporter counts for the automatic hiding (verified for more than 7 days, not sanctioned, US-51.2). */
  eligible: boolean
}

/** Port: content and profile reports (`reports`). */
export interface ReportsRepository {
  /** A capture or comment that is shown or hidden, or an active account; null otherwise. */
  findTarget(targetType: ReportTarget, targetId: string): Promise<{ ownerId: string } | null>
  findReporter(userId: string): Promise<{ emailVerifiedAt: Date | null; status: string } | null>
  /** Inserts the report; `false` when the reporter already reported this target (US-51.3). */
  createReport(report: NewReport): Promise<boolean>
  countEligibleReports(targetType: ReportTarget, targetId: string): Promise<number>
  /** Hides a shown capture or comment (US-51.2); a profile is not hidden, its reports feed the queue. */
  hideTarget(targetType: ReportTarget, targetId: string): Promise<void>
}
