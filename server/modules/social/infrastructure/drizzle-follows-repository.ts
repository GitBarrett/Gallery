import { and, count, desc, eq, ne, notInArray, sql } from 'drizzle-orm'
import type { Db, Transaction } from '../../../db/client'
import { follows, photos, users } from '../../../db/schema'
import type { FollowsRepository } from '../application/ports'

export const drizzleFollowsRepository = (db: Db | Transaction): FollowsRepository => ({
  async findTarget(username) {
    const [row] = await db
      .select({ id: users.id, username: users.username })
      .from(users)
      .where(
        and(
          sql`lower(${users.username}) = lower(${username})`,
          notInArray(users.status, ['banned', 'pending_deletion']),
        ),
      )
      .limit(1)
    return row ?? null
  },

  async follow(followerId, followedId) {
    const inserted = await db
      .insert(follows)
      .values({ followerId, followedId })
      .onConflictDoNothing()
      .returning({ followerId: follows.followerId })
    const [row] = await db.select({ count: count() }).from(follows).where(eq(follows.followedId, followedId))
    return { changed: inserted.length > 0, followers: row?.count ?? 0 }
  },

  async unfollow(followerId, followedId) {
    await db.delete(follows).where(and(eq(follows.followerId, followerId), eq(follows.followedId, followedId)))
    const [row] = await db.select({ count: count() }).from(follows).where(eq(follows.followedId, followedId))
    return { followers: row?.count ?? 0 }
  },

  async state(followerId, followedId) {
    const [row] = await db.select({ count: count() }).from(follows).where(eq(follows.followedId, followedId))
    if (!followerId) return { following: false, followers: row?.count ?? 0 }
    const [mine] = await db
      .select({ followerId: follows.followerId })
      .from(follows)
      .where(and(eq(follows.followerId, followerId), eq(follows.followedId, followedId)))
      .limit(1)
    return { following: Boolean(mine), followers: row?.count ?? 0 }
  },

  async suggestedPhotographers(viewerId, limit) {
    const rows = await db
      .select({
        username: users.username,
        avatarKey: users.avatarKey,
        capturesCount: count(photos.id),
      })
      .from(users)
      .innerJoin(photos, and(eq(photos.userId, users.id), eq(photos.status, 'published')))
      .where(and(ne(users.id, viewerId), eq(users.status, 'active')))
      .groupBy(users.id, users.username, users.avatarKey)
      .orderBy(desc(count(photos.id)), users.username)
      .limit(limit)
    return rows.map((r) => ({ username: r.username, avatarKey: r.avatarKey, capturesCount: Number(r.capturesCount) }))
  },
})
