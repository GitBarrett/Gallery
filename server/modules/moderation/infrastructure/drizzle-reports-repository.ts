import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import type { Db, Transaction } from '../../../db/client'
import { comments, photos, reports, users } from '../../../db/schema'
import type { ReportsRepository } from '../application/ports'
import { setCommentStatus } from './comment-status'

export const drizzleReportsRepository = (db: Db | Transaction): ReportsRepository => ({
  async findTarget(targetType, targetId) {
    if (targetType === 'photo') {
      const [row] = await db
        .select({ ownerId: photos.userId })
        .from(photos)
        .where(and(eq(photos.id, targetId), inArray(photos.status, ['published', 'hidden'])))
      return row ?? null
    }
    if (targetType === 'comment') {
      const [row] = await db
        .select({ ownerId: comments.userId })
        .from(comments)
        .where(and(eq(comments.id, targetId), inArray(comments.status, ['visible', 'hidden'])))
      return row ?? null
    }
    const [row] = await db
      .select({ ownerId: users.id })
      .from(users)
      .where(and(eq(users.id, targetId), eq(users.status, 'active')))
    return row ?? null
  },
  async findReporter(userId) {
    const [row] = await db
      .select({ emailVerifiedAt: users.emailVerifiedAt, status: users.status })
      .from(users)
      .where(eq(users.id, userId))
    return row ?? null
  },
  async createReport(report) {
    const rows = await db.insert(reports).values(report).onConflictDoNothing().returning({ id: reports.id })
    return rows.length > 0
  },
  async countEligibleReports(targetType, targetId) {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(reports)
      .where(
        and(
          eq(reports.targetType, targetType),
          eq(reports.targetId, targetId),
          eq(reports.eligible, true),
          isNull(reports.resolvedAt), // after a decision, only the new reports count
        ),
      )
    return row?.count ?? 0
  },
  async hideTarget(targetType, targetId) {
    if (targetType === 'photo')
      await db
        .update(photos)
        .set({ status: 'hidden' })
        .where(and(eq(photos.id, targetId), eq(photos.status, 'published')))
    else if (targetType === 'comment') await setCommentStatus(db, targetId, 'hidden')
  },
})
