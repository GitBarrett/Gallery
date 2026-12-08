import { desc, eq } from 'drizzle-orm'
import type { Db, Transaction } from '../../../db/client'
import { comments, dataExports, likes, photos, users } from '../../../db/schema'
import type { DataExportBundle, DataExportRepository } from '../application/data-export'

export const drizzleDataExportRepository = (db: Db | Transaction): DataExportRepository => ({
  async latestForUser(userId) {
    const [row] = await db
      .select({ id: dataExports.id, requestedAt: dataExports.requestedAt, expiresAt: dataExports.expiresAt })
      .from(dataExports)
      .where(eq(dataExports.userId, userId))
      .orderBy(desc(dataExports.requestedAt))
      .limit(1)
    return row ?? null
  },

  async create(input) {
    const [created] = await db
      .insert(dataExports)
      .values({ ...input, status: 'ready' })
      .returning({ id: dataExports.id })
    return created!
  },

  async findById(id) {
    const [row] = await db
      .select({ id: dataExports.id, userId: dataExports.userId, expiresAt: dataExports.expiresAt })
      .from(dataExports)
      .where(eq(dataExports.id, id))
      .limit(1)
    return row ?? null
  },

  async collectBundle(userId, now): Promise<DataExportBundle | null> {
    const [user] = await db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        bio: users.bio,
        locale: users.locale,
        faction: users.faction,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
    if (!user) return null

    const [userPhotos, userComments, userLikes] = await Promise.all([
      db
        .select({
          id: photos.id,
          title: photos.title,
          status: photos.status,
          width: photos.width,
          height: photos.height,
          publishedAt: photos.publishedAt,
        })
        .from(photos)
        .where(eq(photos.userId, userId)),
      db
        .select({ id: comments.id, photoId: comments.photoId, body: comments.body, createdAt: comments.createdAt })
        .from(comments)
        .where(eq(comments.userId, userId)),
      db.select({ photoId: likes.photoId, createdAt: likes.createdAt }).from(likes).where(eq(likes.userId, userId)),
    ])

    return {
      exportedAt: now.toISOString(),
      account: { ...user, createdAt: user.createdAt.toISOString() },
      captures: userPhotos.map((p) => ({ ...p, publishedAt: p.publishedAt?.toISOString() ?? null })),
      comments: userComments.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() })),
      likes: userLikes.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() })),
    }
  },
})
