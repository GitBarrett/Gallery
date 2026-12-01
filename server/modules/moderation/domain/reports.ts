/** Minimum verified account age (7 days) for a report to count toward automatic hiding (US-51.2, 08-securite.md § 8). */
export const ELIGIBLE_REPORTER_AGE_MS = 7 * 86_400_000

/**
 * Only active accounts verified for more than 7 days count toward automatic hiding (`moderation.reportsToHide`),
 * preventing 3 fresh or sanctioned accounts from hiding content (US-51.2).
 */
export const isEligibleReporter = (reporter: { emailVerifiedAt: Date | null; status: string }, now: Date): boolean =>
  reporter.status === 'active' &&
  reporter.emailVerifiedAt !== null &&
  now.getTime() - reporter.emailVerifiedAt.getTime() >= ELIGIBLE_REPORTER_AGE_MS
