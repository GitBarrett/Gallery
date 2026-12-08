import { and, count, eq, isNull, sql } from 'drizzle-orm'
import type { AchievementFacts } from '../../../../shared/domain/achievements'
import type { Db, Transaction } from '../../../db/client'
import { collections, photos, userBadges, users } from '../../../db/schema'
import type { AchievementsRepository } from '../application/ports'

export const drizzleAchievementsRepository = (db: Db | Transaction): AchievementsRepository => ({
  async findUserIdByUsername(username) {
    const [row] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(sql`lower(${users.username}) = lower(${username})`, isNull(users.deletionRequestedAt)))
      .limit(1)
    return row?.id ?? null
  },

  async loadFacts(userId): Promise<AchievementFacts> {
    const [photoStats] = await db
      .select({
        capturesCount: count(),
        likesReceived: sql<number>`coalesce(sum(${photos.likesCount}), 0)::int`,
        bestQualityRank: sql<number>`coalesce(max(${photos.qualityTierNotified}), 0)::int`,
      })
      .from(photos)
      .where(and(eq(photos.userId, userId), eq(photos.status, 'published')))

    const [colStats] = await db
      .select({ collectionsCount: count() })
      .from(collections)
      .where(and(eq(collections.userId, userId), eq(collections.isPublic, true)))

    const badgeRows = await db
      .select({ badgeKey: userBadges.badgeKey, awardedAt: userBadges.awardedAt })
      .from(userBadges)
      .where(eq(userBadges.userId, userId))

    const badges = new Map<string, Date>()
    for (const row of badgeRows) {
      const existing = badges.get(row.badgeKey)
      if (!existing || row.awardedAt < existing) badges.set(row.badgeKey, row.awardedAt)
    }

    return {
      capturesCount: Number(photoStats?.capturesCount ?? 0),
      likesReceived: Number(photoStats?.likesReceived ?? 0),
      collectionsCount: Number(colStats?.collectionsCount ?? 0),
      bestQualityRank: Number(photoStats?.bestQualityRank ?? 0),
      badges,
    }
  },
})
