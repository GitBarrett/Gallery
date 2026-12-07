import type { Db, Transaction } from '../../../db/client'
import { userBadges } from '../../../db/schema'
import type { BadgesRepository } from '../application/badges'

export const drizzleBadgesRepository = (db: Db | Transaction): BadgesRepository => ({
  async awardOnce(userId, badgeKey) {
    await db.insert(userBadges).values({ userId, badgeKey, contestId: null }).onConflictDoNothing()
  },
})
