import { desc, eq } from 'drizzle-orm'
import type { Db, Transaction } from '../../../db/client'
import { appeals, moderationDecisions, photos } from '../../../db/schema'
import type { AppealsRepository } from '../application/appeals'

export const drizzleAppealsRepository = (db: Db | Transaction): AppealsRepository => ({
  async findDecision(decisionId) {
    const [row] = await db
      .select({
        id: moderationDecisions.id,
        targetType: moderationDecisions.targetType,
        targetId: moderationDecisions.targetId,
        moderatorId: moderationDecisions.moderatorId,
        createdAt: moderationDecisions.createdAt,
        photoUserId: photos.userId,
      })
      .from(moderationDecisions)
      .leftJoin(photos, eq(moderationDecisions.targetId, photos.id))
      .where(eq(moderationDecisions.id, decisionId))
      .limit(1)
    if (!row) return null
    return {
      id: row.id,
      targetType: row.targetType,
      targetId: row.targetId,
      ownerId: row.targetType === 'avatar' ? row.targetId : row.photoUserId,
      moderatorId: row.moderatorId,
      createdAt: row.createdAt,
    }
  },

  async findByDecision(decisionId) {
    const [row] = await db.select().from(appeals).where(eq(appeals.decisionId, decisionId)).limit(1)
    return row ? { ...row, status: row.status as 'pending' | 'upheld' | 'overturned' } : null
  },

  async findById(id) {
    const [row] = await db
      .select({
        appeal: appeals,
        moderatorId: moderationDecisions.moderatorId,
      })
      .from(appeals)
      .innerJoin(moderationDecisions, eq(appeals.decisionId, moderationDecisions.id))
      .where(eq(appeals.id, id))
      .limit(1)
    if (!row) return null
    return {
      ...row.appeal,
      status: row.appeal.status as 'pending' | 'upheld' | 'overturned',
      moderatorId: row.moderatorId,
    }
  },

  async listPending() {
    const rows = await db.select().from(appeals).where(eq(appeals.status, 'pending')).orderBy(desc(appeals.createdAt))
    return rows.map((r) => ({ ...r, status: r.status as 'pending' | 'upheld' | 'overturned' }))
  },

  async create(input) {
    const [created] = await db.insert(appeals).values(input).returning()
    return { ...created!, status: created!.status as 'pending' | 'upheld' | 'overturned' }
  },

  async resolve(id, input) {
    const updated = await db
      .update(appeals)
      .set({ status: input.outcome, handledBy: input.handledBy, resolutionReason: input.reason, resolvedAt: input.at })
      .where(eq(appeals.id, id))
      .returning({ id: appeals.id })
    return updated.length > 0
  },
})
