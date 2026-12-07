import { and, asc, desc, eq, inArray, isNull, notInArray, sql, type SQL } from 'drizzle-orm'
import type { Db, Transaction } from '../../../db/client'
import { commentLikes, comments, photos, users } from '../../../db/schema'
import type { CommentsRepository } from '../application/ports'
import { photoTarget } from './photo-target'

// The like and the counter change in one statement: of two concurrent likes, one inserts, one finds the row
const counter = async (db: Db | Transaction, commentId: string) =>
  (await db.select({ n: comments.likesCount }).from(comments).where(eq(comments.id, commentId)))[0]?.n ?? 0

// A comment of a list: visible, by an author neither banned nor leaving
const shownRule = and(eq(comments.status, 'visible'), notInArray(users.status, ['banned', 'pending_deletion']))

// Q122: the most likes of one of the author's public captures, the colour of their name
const bestLikes = (userId: SQL | typeof comments.userId) => sql<number | null>`(select max(p.likes_count)::int
  from photos p join game_versions v on v.id = p.game_version_id
  where p.user_id = ${userId} and p.status = 'published' and not v.archived)`

const columns = (viewerId?: string) => ({
  id: comments.id,
  parentId: comments.parentId,
  deleted: sql<boolean>`${comments.deletedAt} is not null`,
  body: comments.body,
  userId: comments.userId,
  username: users.username,
  avatarKey: users.avatarKey,
  authorBestLikes: bestLikes(comments.userId),
  createdAt: comments.createdAt,
  editedAt: comments.editedAt,
  likes: comments.likesCount,
  liked: viewerId
    ? sql<boolean>`exists (select 1 from ${commentLikes} where comment_id = ${comments.id} and user_id = ${viewerId}::uuid)`
    : sql<boolean>`false`,
})

/** comments and comment_likes tables, and the counter of photos, changed in the same statement. */
export const drizzleCommentsRepository = (db: Db | Transaction): CommentsRepository => ({
  target: (photoId) => photoTarget(db, photoId),
  async accountCreatedAt(userId) {
    const [row] = await db.select({ at: users.createdAt }).from(users).where(eq(users.id, userId))
    return row?.at ?? null
  },
  async add({ photoId, userId, body, parentId }) {
    const rows = await db.execute<{ id: string; created_at: string; best_likes: number | null }>(sql`
      with added as (
        insert into ${comments} (photo_id, user_id, body, parent_id)
        values (${photoId}::uuid, ${userId}::uuid, ${body}, ${parentId ?? null}::uuid)
        returning id, photo_id, created_at
      ), counted as (
        update ${photos} set comments_count = comments_count + 1 where ${photos.id} in (select photo_id from added)
      )
      select id, created_at, ${bestLikes(sql`${userId}::uuid`)} as best_likes from added`)
    const [row] = Array.from(rows)
    return { id: row!.id, createdAt: new Date(row!.created_at), authorBestLikes: row!.best_likes }
  },
  async find(id) {
    const [row] = await db
      .select({
        id: comments.id,
        photoId: comments.photoId,
        userId: comments.userId,
        photoAuthorId: photos.userId,
        createdAt: comments.createdAt,
        status: comments.status,
        parentId: comments.parentId,
        deletedAt: comments.deletedAt,
      })
      .from(comments)
      .innerJoin(photos, eq(photos.id, comments.photoId))
      .where(eq(comments.id, id))
    if (!row) return null
    const { status, deletedAt, ...comment } = row
    const deleted = deletedAt !== null
    const shown = status === 'visible' && !deleted && Boolean((await photoTarget(db, row.photoId))?.public)
    return { ...comment, deleted, shown }
  },
  async edit(id, body, at) {
    await db.update(comments).set({ body, editedAt: at }).where(eq(comments.id, id))
  },
  async remove(id) {
    // Its replies go with it (cascade): the counter loses every one still counted, read before the delete
    const rows = await db.execute<{ id: string }>(sql`
      with counted_before as (
        select photo_id from ${comments}
        where (id = ${id}::uuid or parent_id = ${id}::uuid) and status = 'visible' and deleted_at is null
      ), gone as (delete from ${comments} where id = ${id}::uuid returning id),
      counted as (
        update ${photos} set comments_count = comments_count - (select count(*) from counted_before)
        where ${photos.id} in (select photo_id from counted_before)
      )
      select id from gone`)
    return Array.from(rows).length > 0
  },
  async replyCount(id) {
    const [row] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(comments)
      .where(and(eq(comments.parentId, id), eq(comments.status, 'visible')))
    return row?.n ?? 0
  },
  async tombstone(id, at) {
    await db.execute(sql`
      with gone as (
        update ${comments} set deleted_at = ${at.toISOString()}::timestamptz, body = ''
        where id = ${id}::uuid and deleted_at is null returning photo_id, status
      )
      update ${photos} set comments_count = comments_count - 1
      where ${photos.id} in (select photo_id from gone where status = 'visible')`)
  },
  async list(photoId, after, limit, viewerId) {
    // The position of the last comment shown, read from the table: the Date of the cursor holds milliseconds,
    // `created_at` microseconds (the neighbours of the photo page met it). A deleted last comment ends the list.
    const position = after
      ? sql`(${comments.createdAt}, ${comments.id}) < (select c.created_at, c.id from comments c where c.id = ${after.id}::uuid)`
      : undefined
    return db
      .select(columns(viewerId))
      .from(comments)
      .innerJoin(users, eq(users.id, comments.userId))
      .where(and(eq(comments.photoId, photoId), isNull(comments.parentId), shownRule, position))
      .orderBy(desc(comments.createdAt), desc(comments.id))
      .limit(limit)
  },
  async replies(rootIds, viewerId) {
    if (!rootIds.length) return []
    return db
      .select(columns(viewerId))
      .from(comments)
      .innerJoin(users, eq(users.id, comments.userId))
      .where(and(inArray(comments.parentId, rootIds), shownRule))
      .orderBy(asc(comments.createdAt), asc(comments.id))
  },
  async addLike(userId, commentId) {
    const rows = await db.execute<{ likes: number }>(sql`
      with added as (
        insert into ${commentLikes} (user_id, comment_id) values (${userId}::uuid, ${commentId}::uuid)
        on conflict do nothing returning comment_id
      )
      update ${comments} set likes_count = likes_count + 1
      where ${comments.id} in (select comment_id from added) returning likes_count as likes`)
    const [row] = Array.from(rows)
    return row ? { changed: true, likes: row.likes } : { changed: false, likes: await counter(db, commentId) }
  },
  async removeLike(userId, commentId) {
    const rows = await db.execute<{ likes: number }>(sql`
      with gone as (
        delete from ${commentLikes} where user_id = ${userId}::uuid and comment_id = ${commentId}::uuid
        returning comment_id
      )
      update ${comments} set likes_count = likes_count - 1
      where ${comments.id} in (select comment_id from gone) returning likes_count as likes`)
    const [row] = Array.from(rows)
    return row ? { changed: true, likes: row.likes } : { changed: false, likes: await counter(db, commentId) }
  },
})
