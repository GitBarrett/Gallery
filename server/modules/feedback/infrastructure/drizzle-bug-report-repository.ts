import { and, desc, eq, gte, inArray, isNull, sql } from 'drizzle-orm'
import type { Db, Transaction } from '../../../db/client'
import { auditLog, bugReports, users } from '../../../db/schema'
import type { BugReportRepository } from '../application/ports'

export const drizzleBugReportRepository = (db: Db | Transaction): BugReportRepository => ({
  async countSpamByUser(userId) {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(bugReports)
      .where(and(eq(bugReports.userId, userId), eq(bugReports.status, 'spam')))
    return row?.count ?? 0
  },

  async accountCreatedAt(userId) {
    const [row] = await db.select({ createdAt: users.createdAt }).from(users).where(eq(users.id, userId))
    return row?.createdAt ?? null
  },

  async findRecentDuplicate(fingerprint, since) {
    const [row] = await db
      .select({ id: bugReports.id })
      .from(bugReports)
      .where(
        and(
          eq(bugReports.fingerprint, fingerprint),
          gte(bugReports.createdAt, since),
          isNull(bugReports.duplicateOf),
          inArray(bugReports.status, ['queued', 'sent', 'held']),
        ),
      )
      .orderBy(desc(bugReports.createdAt))
      .limit(1)
    return row ?? null
  },

  async countRecentNonDuplicate(since) {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(bugReports)
      .where(
        and(
          gte(bugReports.createdAt, since),
          isNull(bugReports.duplicateOf),
          inArray(bugReports.status, ['queued', 'sent']),
        ),
      )
    return row?.count ?? 0
  },

  async hasHeldReportSince(since) {
    const [row] = await db
      .select({ id: bugReports.id })
      .from(bugReports)
      .where(and(gte(bugReports.createdAt, since), eq(bugReports.status, 'held')))
      .limit(1)
    return Boolean(row)
  },

  async findActiveAdminIds() {
    const rows = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.role, 'admin'), eq(users.status, 'active')))
    return rows.map((r) => r.id)
  },

  async create(report) {
    await db.insert(bugReports).values(report)
  },

  async findById(id) {
    const [row] = await db.select().from(bugReports).where(eq(bugReports.id, id))
    return (row as ReturnType<typeof Object> & typeof row) ?? null
  },

  async markSent(id, githubIssueNumber, screenshotKey) {
    await db
      .update(bugReports)
      .set({
        status: sql`case when ${bugReports.duplicateOf} is not null then 'duplicate' else 'sent' end`,
        githubIssueNumber,
        ...(screenshotKey !== undefined ? { screenshotKey } : {}),
      })
      .where(eq(bugReports.id, id))
  },

  async markSpam(id, actorId) {
    const [existing] = await db.select({ status: bugReports.status }).from(bugReports).where(eq(bugReports.id, id))
    if (!existing) return false
    await db.update(bugReports).set({ status: 'spam' }).where(eq(bugReports.id, id))
    await db.insert(auditLog).values({
      id: crypto.randomUUID(),
      actorId,
      action: 'bug_report.spam',
      targetType: 'bug_report',
      targetId: id,
      before: { status: existing.status },
      after: { status: 'spam' },
    })
    return true
  },

  async listRecent(limit = 100) {
    const rows = await db.select().from(bugReports).orderBy(desc(bugReports.createdAt)).limit(limit)
    return rows as unknown as Awaited<ReturnType<NonNullable<BugReportRepository['listRecent']>>>
  },
})
