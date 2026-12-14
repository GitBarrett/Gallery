import { eq } from 'drizzle-orm'
import type { Db, Transaction } from '../../../db/client'
import { auditLog, photoMetadata, photos } from '../../../db/schema'
import type { QuestHighlightRepository } from '../application/quest-highlight'

export const drizzleQuestHighlightRepository = (db: Db | Transaction): QuestHighlightRepository => ({
  async findCaption(photoId) {
    const [row] = await db
      .select({ caption: photoMetadata.caption })
      .from(photos)
      .leftJoin(photoMetadata, eq(photoMetadata.photoId, photos.id))
      .where(eq(photos.id, photoId))
      .limit(1)
    return row ? { caption: row.caption } : null
  },

  async setQuestHighlight(photoId, highlight) {
    await db.update(photos).set({ questHighlight: highlight }).where(eq(photos.id, photoId))
  },

  async audit(actorId, action, targetId) {
    await db.insert(auditLog).values({ actorId, action, targetType: 'photo', targetId })
  },
})
