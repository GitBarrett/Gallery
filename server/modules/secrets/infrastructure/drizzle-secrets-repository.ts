import { and, asc, desc, eq, isNotNull, sql } from 'drizzle-orm'
import type { AdminSecretQuestView } from '../../../../shared/contracts/secrets'
import type { Db, Transaction } from '../../../db/client'
import { auditLog, secretProgress, secretQuests, secretSteps, userBadges, users } from '../../../db/schema'
import type { AdminSecretsRepository } from '../application/admin-secrets'
import type { SecretsRepository } from '../application/ports'

export const drizzleSecretsRepository = (db: Db | Transaction): SecretsRepository => ({
  async findQuestBySlug(slug) {
    const [row] = await db.select().from(secretQuests).where(eq(secretQuests.slug, slug)).limit(1)
    return row ? { ...row, status: row.status as 'draft' | 'active' | 'closed' } : null
  },

  async findActiveQuest() {
    const [row] = await db.select().from(secretQuests).where(eq(secretQuests.status, 'active')).limit(1)
    return row ? { ...row, status: row.status as 'active' } : null
  },

  async listSteps(questId) {
    return db.select().from(secretSteps).where(eq(secretSteps.questId, questId)).orderBy(asc(secretSteps.stepOrder))
  },

  async getUserStep(questId, userId) {
    const [row] = await db
      .select({ currentStep: secretProgress.currentStep, completedAt: secretProgress.completedAt })
      .from(secretProgress)
      .where(and(eq(secretProgress.questId, questId), eq(secretProgress.userId, userId)))
      .limit(1)
    return row ?? null
  },

  async advanceProgress({ questId, userId, nextStep, completedAt, badgeKey }) {
    await db
      .insert(secretProgress)
      .values({ questId, userId, currentStep: nextStep, completedAt })
      .onConflictDoUpdate({
        target: [secretProgress.questId, secretProgress.userId],
        set: { currentStep: nextStep, completedAt },
      })
    if (badgeKey) {
      await db.insert(userBadges).values({ userId, badgeKey, contestId: null }).onConflictDoNothing()
    }
  },

  async listHall(questId, limit) {
    const rows = await db
      .select({ username: users.username, completedAt: secretProgress.completedAt })
      .from(secretProgress)
      .innerJoin(users, eq(secretProgress.userId, users.id))
      .where(
        and(
          eq(secretProgress.questId, questId),
          eq(secretProgress.showInHall, true),
          isNotNull(secretProgress.completedAt),
        ),
      )
      .orderBy(asc(secretProgress.completedAt))
      .limit(limit)
    return rows.map((r) => ({ username: r.username, completedAt: r.completedAt! }))
  },

  async hideFromHall(questId, userId) {
    await db
      .update(secretProgress)
      .set({ showInHall: false })
      .where(and(eq(secretProgress.questId, questId), eq(secretProgress.userId, userId)))
  },
})

const stepsCountSql = sql<number>`(select count(*)::int from secret_steps ss where ss.quest_id = ${secretQuests.id})`

const mapAdminQuest = (row: typeof secretQuests.$inferSelect & { stepsCount: number }): AdminSecretQuestView => ({
  id: row.id,
  slug: row.slug,
  titleEn: row.titleEn,
  titleFr: row.titleFr,
  badgeKey: row.badgeKey,
  status: row.status as 'draft' | 'active' | 'closed',
  stepsCount: row.stepsCount,
  introEn: row.introEn,
  introFr: row.introFr,
  objectNameEn: row.objectNameEn,
  objectNameFr: row.objectNameFr,
})

export const drizzleAdminSecretsRepository = (db: Db | Transaction): AdminSecretsRepository => ({
  async listQuests() {
    const rows = await db
      .select({ quest: secretQuests, stepsCount: stepsCountSql })
      .from(secretQuests)
      .orderBy(desc(secretQuests.createdAt))
    return rows.map((r) => mapAdminQuest({ ...r.quest, stepsCount: r.stepsCount }))
  },

  async findBySlug(slug) {
    const [row] = await db
      .select({ quest: secretQuests, stepsCount: stepsCountSql })
      .from(secretQuests)
      .where(eq(secretQuests.slug, slug))
      .limit(1)
    return row ? mapAdminQuest({ ...row.quest, stepsCount: row.stepsCount }) : null
  },

  async findById(id) {
    const [row] = await db
      .select({ quest: secretQuests, stepsCount: stepsCountSql })
      .from(secretQuests)
      .where(eq(secretQuests.id, id))
      .limit(1)
    return row ? mapAdminQuest({ ...row.quest, stepsCount: row.stepsCount }) : null
  },

  async createQuest(input) {
    const [created] = await db
      .insert(secretQuests)
      .values({ ...input, status: 'draft' })
      .returning()
    return mapAdminQuest({ ...created!, stepsCount: 0 })
  },

  async upsertStep(input) {
    await db
      .insert(secretSteps)
      .values(input)
      .onConflictDoUpdate({
        target: [secretSteps.questId, secretSteps.stepOrder],
        set: {
          triggerType: input.triggerType,
          requiredContext: input.requiredContext,
          answerHmac: input.answerHmac,
          clueEn: input.clueEn,
          clueFr: input.clueFr,
        },
      })
  },

  async setStatus(id, status) {
    const [updated] = await db.update(secretQuests).set({ status }).where(eq(secretQuests.id, id)).returning()
    if (!updated) return null
    return this.findById(updated.id)
  },

  async setTexts(id, texts) {
    const [updated] = await db.update(secretQuests).set(texts).where(eq(secretQuests.id, id)).returning()
    if (!updated) return null
    return this.findById(updated.id)
  },

  async audit(actorId, action, targetId) {
    await db.insert(auditLog).values({ actorId, action, targetType: 'secret_quest', targetId })
  },
})
