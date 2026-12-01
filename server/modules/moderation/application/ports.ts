import type { ReportReason, ReportTarget } from '../../../../shared/domain/reports'
import type { SocialPlatform } from '../../../../shared/domain/social-links'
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
  /** Eligible reports not closed by a decision yet. */
  countEligibleReports(targetType: ReportTarget, targetId: string): Promise<number>
  /** Hides a shown capture or comment (US-51.2); a profile is not hidden, its reports feed the queue. */
  hideTarget(targetType: ReportTarget, targetId: string): Promise<void>
}

/** An open report shown in the queue (US-52.1). */
export interface QueueReport {
  reason: ReportReason
  comment: string | null
  /** Counts for the automatic hiding (US-51.2). */
  eligible: boolean
  createdAt: Date
}

/** A content or profile waiting for a moderator (US-52.1). */
export interface QueueItem {
  targetType: ReportTarget
  targetId: string
  /** Status of the capture, the comment or the account. */
  status: string
  authorId: string
  authorUsername: string
  /** The capture itself, or the commented one; null for a profile. */
  photoId: string | null
  /** Title of the capture, text of the comment; null for a profile. */
  text: string | null
  /** The oldest open report, or the content's date when it waits without report (automatic moderation). */
  since: Date
  /** Raw scores of the automatic moderation of a capture (US-52.6). */
  scores: Record<string, unknown> | null
  reports: QueueReport[]
  /** The social links of a reported profile (US-82.6); empty for a capture or a comment. */
  links: { platform: SocialPlatform; handle: string }[]
}

/** Port: the moderation queue and the moderators' decisions (`photos`, `comments`, `reports`, `audit_log`). */
export interface ModerationQueueRepository {
  /** Captures `pending_review` and every target with an open report (hidden by the reports or not), oldest first. */
  listQueue(limit: number): Promise<QueueItem[]>
  /** Author and status of a capture, a comment (with its capture) or an account; null when gone. */
  findTarget(
    targetType: ReportTarget,
    targetId: string,
  ): Promise<{ authorId: string; status: string; photoId: string | null } | null>
  /** A capture as the queue shows it, whatever its status (US-52.6); null when gone. */
  findCapture(photoId: string): Promise<QueueItem | null>
  /** `published` also dates the first publication. */
  setPhotoStatus(photoId: string, status: 'published' | 'hidden' | 'rejected', at: Date): Promise<void>
  setCommentStatus(commentId: string, status: 'visible' | 'hidden'): Promise<void>
  /** The open reports of the target leave the queue. */
  resolveReports(targetType: ReportTarget, targetId: string, at: Date): Promise<void>
  /** Captures of the account that are published (US-71.3: the first one is explained). */
  publishedCount(userId: string): Promise<number>
  /** Deletes a social link of an account (US-82.6); its handle, or null when there was none. */
  removeSocialLink(userId: string, platform: SocialPlatform): Promise<string | null>
  /** A sanction in the history of the account (US-53.1); its id. */
  recordSanction(sanction: {
    userId: string
    type: 'warning' | 'suspension' | 'ban'
    endsAt: Date | null
    reason: string
    rule: string
    moderatorId: string
  }): Promise<string>
  /** The account suspended until `until` (US-53.2). */
  suspendAccount(userId: string, until: Date): Promise<void>
  /** The account active again, its running suspension marked lifted by `by` (US-53.1). */
  liftSuspension(userId: string, at: Date, by: string): Promise<void>
  /** The email and OAuth identities of an account, to fingerprint at its ban (US-53.5). */
  accountIdentities(userId: string): Promise<{ email: string | null; oauth: { provider: string; subject: string }[] }>
  /** Banned (US-53.3): the account ended, its sessions revoked; its captures leave every list by its status. */
  banAccount(userId: string, at: Date): Promise<void>
  /** The fingerprints a ban keeps for a year against signing up again (US-53.5). */
  recordBannedIdentity(row: {
    emailHmac: string | null
    oauthSubjectHmacs: string[]
    reasonRef: string
    expiresAt: Date
  }): Promise<void>
  /** The ban lifted (US-53.4): the account active again, its fingerprints removed, the sanction marked lifted. */
  liftBan(userId: string, at: Date, by: string): Promise<void>
  /** Insert-only row of the audit_log (US-58.1). */
  writeAudit(entry: {
    actorId: string
    action: string
    targetType: string
    targetId: string
    before: unknown
    after: unknown
  }): Promise<void>
}

/** Port: the images of a capture in the private bucket (03 § Pipeline image 6), implemented by the media module. */
export interface CaptureImages {
  /** Hidden: the variants go to `trash/`, the public addresses are purged from the edge cache. */
  hide(photoId: string): Promise<void>
  /** Published again: the variants come back from `trash/`. */
  restore(photoId: string): Promise<void>
  /** Removed: the cleaned original goes to `trash/` too. */
  remove(photoId: string): Promise<void>
  /** A removed capture can still come back: its original waits in `trash/` (30 days). */
  restorable(photoId: string): Promise<boolean>
}
