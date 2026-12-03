import { and, eq, isNull, lt, or } from 'drizzle-orm'
import type { Db, Transaction } from '../../../db/client'
import { moderationDecisions, reports, sanctions } from '../../../db/schema'
import type { Clock } from '../../../platform/clock'

const YEAR_MS = 365 * 24 * 3600_000

/**
 * Daily cron (03 § Crons, privacy.md, T-57a): moderation history kept one year. Decisions one year after they were
 * taken, reports one year after a moderator decided on their target, sanctions one year after they ended (lifted,
 * suspension over, warning given). A ban still in force is kept: it has not ended. Idempotent.
 */
export async function purgeModerationHistory(db: Db | Transaction, clock: Clock): Promise<void> {
  const cutoff = new Date(clock.now().getTime() - YEAR_MS)
  await db.delete(moderationDecisions).where(lt(moderationDecisions.createdAt, cutoff))
  await db.delete(reports).where(lt(reports.resolvedAt, cutoff))
  await db
    .delete(sanctions)
    .where(
      or(
        lt(sanctions.liftedAt, cutoff),
        and(isNull(sanctions.liftedAt), eq(sanctions.type, 'suspension'), lt(sanctions.endsAt, cutoff)),
        and(eq(sanctions.type, 'warning'), lt(sanctions.createdAt, cutoff)),
      ),
    )
}
