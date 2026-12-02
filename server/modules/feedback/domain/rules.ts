import {
  BUG_REPORT_MIN_ELAPSED_MS,
  VISITOR_BUG_CATEGORY,
  type BugReportCategory,
} from '../../../../shared/domain/feedback'
import { err, ok, type Result } from '../../../../shared/domain/result'

export const BUG_REPORT_SPAM_THRESHOLD = 3
export const BUG_REPORT_BREAKER_PER_HOUR = 30
export const BUG_REPORT_DUPLICATE_WINDOW_DAYS = 7
export const YOUNG_ACCOUNT_MS = 24 * 60 * 60_000

export interface FeedbackRateRule {
  name: string
  limit: number
  windowSeconds: number
}

export const VISITOR_HOURLY_RULE: FeedbackRateRule = { name: 'bug_report_visitor_h', limit: 1, windowSeconds: 3600 }
export const VISITOR_DAILY_RULE: FeedbackRateRule = { name: 'bug_report_visitor_d', limit: 3, windowSeconds: 86_400 }
export const YOUNG_DAILY_RULE: FeedbackRateRule = { name: 'bug_report_young_d', limit: 1, windowSeconds: 86_400 }
export const MEMBER_HOURLY_RULE: FeedbackRateRule = { name: 'bug_report_member_h', limit: 3, windowSeconds: 3600 }
export const MEMBER_DAILY_RULE: FeedbackRateRule = { name: 'bug_report_member_d', limit: 10, windowSeconds: 86_400 }

export interface FeedbackRatePlan {
  subject: string
  hourly: FeedbackRateRule
  daily: FeedbackRateRule | null
  rules: FeedbackRateRule[]
}

/** Anti-bot trap (US-60.4): filled honeypot OR submitted less than 3 seconds after opening. */
export function isBotSubmission(honeypot: string | undefined, elapsedMs: number): boolean {
  return Boolean(honeypot && honeypot.trim().length > 0) || elapsedMs < BUG_REPORT_MIN_ELAPSED_MS
}

/** Visitors and unverified accounts can only submit `cant_sign_in` (US-60.2, 08-securite.md Annexe B). */
export function canSubmitCategory(
  actor: { emailVerified: boolean } | null,
  category: BugReportCategory,
): Result<void, 'category_forbidden'> {
  if (!actor?.emailVerified && category !== VISITOR_BUG_CATEGORY) return err('category_forbidden')
  return ok(undefined)
}

/** Keeps an http(s) URL or relative path without fragments or credentials, capped at 512 chars. */
export function sanitizePageUrl(raw: string | undefined): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('/')) return trimmed.split('#')[0]!.slice(0, 512)
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    parsed.username = ''
    parsed.password = ''
    parsed.hash = ''
    return parsed.toString().slice(0, 512)
  } catch {
    return null
  }
}

/** Truncates user-agent to a safe bounded length. */
export function sanitizeUserAgent(raw: string | undefined): string | null {
  const trimmed = raw?.trim()
  return trimmed ? trimmed.slice(0, 500) : null
}

/** Temporary R2 key for raw uploaded screenshot before T-54b re-encodes via Images binding. */
export const feedbackIncomingKey = (id: string) => `feedback/incoming/${id}`

/** Selects tiered rate limits (US-60.3): visitor/unverified, young (<24h), or established member. */
export function rateLimitPlanFor(
  actor: { id: string; emailVerified: boolean } | null,
  accountCreatedAt: Date | null,
  ipHash: string,
  now: Date,
): FeedbackRatePlan {
  if (!actor?.emailVerified) {
    return {
      subject: `ip:${ipHash}`,
      hourly: VISITOR_HOURLY_RULE,
      daily: VISITOR_DAILY_RULE,
      rules: [VISITOR_HOURLY_RULE, VISITOR_DAILY_RULE],
    }
  }
  const isYoung = !accountCreatedAt || now.getTime() - accountCreatedAt.getTime() < YOUNG_ACCOUNT_MS
  if (isYoung) {
    return {
      subject: `user:${actor.id}`,
      hourly: YOUNG_DAILY_RULE,
      daily: null,
      rules: [YOUNG_DAILY_RULE],
    }
  }
  return {
    subject: `user:${actor.id}`,
    hourly: MEMBER_HOURLY_RULE,
    daily: MEMBER_DAILY_RULE,
    rules: [MEMBER_HOURLY_RULE, MEMBER_DAILY_RULE],
  }
}
