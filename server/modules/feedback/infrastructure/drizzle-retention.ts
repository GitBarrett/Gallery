import { isNotNull, lt, and } from 'drizzle-orm'
import type { Db, Transaction } from '../../../db/client'
import { bugReports } from '../../../db/schema'
import type { Clock } from '../../../platform/clock'
import type { FeedbackObjectStorage } from '../application/ports'

/**
 * Daily cron (03 § Crons, privacy.md, T-57a): bug reports 12 months after they were sent, their screenshot in R2
 * first (a failure leaves the row, retried the next day). The GitHub issues hold no personal data (T-54b). Idempotent.
 */
export async function purgeOldBugReports(
  db: Db | Transaction,
  storage: Pick<FeedbackObjectStorage, 'delete'>,
  clock: Clock,
): Promise<void> {
  const cutoff = new Date(clock.now().getTime() - 365 * 24 * 3600_000)
  const shots = await db
    .select({ key: bugReports.screenshotKey })
    .from(bugReports)
    .where(and(lt(bugReports.createdAt, cutoff), isNotNull(bugReports.screenshotKey)))
  for (const { key } of shots) await storage.delete(key!)
  await db.delete(bugReports).where(lt(bugReports.createdAt, cutoff))
}
