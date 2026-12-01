import { hasInsult } from './account-rules'
import { err, ok, type Result } from './result'

// Bug report rules shared between form and server (02-specs-fonctionnelles.md § 7, US-60).

export const BUG_REPORT_CATEGORIES = ['upload_failed', 'display', 'search', 'social', 'cant_sign_in', 'other'] as const
export type BugReportCategory = (typeof BUG_REPORT_CATEGORIES)[number]
export const VISITOR_BUG_CATEGORY: BugReportCategory = 'cant_sign_in'

export const BUG_REPORT_MIN_CHARS = 20
export const BUG_REPORT_MAX_CHARS = 5000
export const BUG_REPORT_MAX_LINKS = 2
export const BUG_REPORT_MIN_ELAPSED_MS = 3000
export const BUG_REPORT_MAX_SCREENSHOT_BYTES = 5_000_000

export type BugReportBodyProblem = 'too_short' | 'too_long' | 'too_many_links' | 'insult'

export { hasInsult }

const LINK_PATTERN = /(?:https?:\/\/|www\.)\S+/gi

export function countLinks(text: string): number {
  return text.match(LINK_PATTERN)?.length ?? 0
}

/** Validates and trims a bug report body (20–5000 code points, <= 2 links, no insults). */
export function validateBugReportBody(body: string): Result<string, BugReportBodyProblem> {
  const trimmed = body.trim()
  const length = [...trimmed].length
  if (length < BUG_REPORT_MIN_CHARS) return err('too_short')
  if (length > BUG_REPORT_MAX_CHARS) return err('too_long')
  if (countLinks(trimmed) > BUG_REPORT_MAX_LINKS) return err('too_many_links')
  if (hasInsult(trimmed)) return err('insult')
  return ok(trimmed)
}

/** Normalizes text for 7-day duplicate fingerprinting (US-60.5). */
export function normalizeBugReportText(body: string): string {
  return body.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ')
}

/** Human-facing reference derived deterministically from UUID + UTC timestamp, e.g. BR-2611-A1B2. */
export function formatBugReportReference(id: string, createdAt: Date): string {
  const yy = String(createdAt.getUTCFullYear()).slice(-2)
  const mm = String(createdAt.getUTCMonth() + 1).padStart(2, '0')
  const suffix = id.replace(/-/g, '').slice(-4).toUpperCase()
  return `BR-${yy}${mm}-${suffix}`
}

/** Visitors and unverified accounts may only report sign-in problems (US-60.2, 08-securite.md Annexe B). */
export function allowedCategoriesFor(actor: { emailVerified: boolean } | null): readonly BugReportCategory[] {
  return actor?.emailVerified ? BUG_REPORT_CATEGORIES : [VISITOR_BUG_CATEGORY]
}
