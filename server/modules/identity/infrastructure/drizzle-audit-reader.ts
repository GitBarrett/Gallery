import { and, desc, eq, gte, lte, type SQL } from 'drizzle-orm'
import type { Db } from '../../../db/client'
import { auditLog } from '../../../db/schema'
import type { AuditReader } from '../application/audit'

export const drizzleAuditReader = (db: Db): AuditReader => ({
  async list({ actorId, action, from, to }) {
    const conds: SQL[] = []
    if (actorId) conds.push(eq(auditLog.actorId, actorId))
    if (action) conds.push(eq(auditLog.action, action))
    if (from) conds.push(gte(auditLog.createdAt, from))
    if (to) conds.push(lte(auditLog.createdAt, to))
    return db
      .select({
        id: auditLog.id,
        actorId: auditLog.actorId,
        action: auditLog.action,
        targetType: auditLog.targetType,
        targetId: auditLog.targetId,
        before: auditLog.before,
        after: auditLog.after,
        createdAt: auditLog.createdAt,
      })
      .from(auditLog)
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(desc(auditLog.createdAt))
      .limit(100)
  },
})
