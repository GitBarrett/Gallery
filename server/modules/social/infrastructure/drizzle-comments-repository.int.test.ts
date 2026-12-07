import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { withRollback } from '../../../../tests/db'
import type { Transaction } from '../../../db/client'
import { comments, gameVersions, photos, users } from '../../../db/schema'
import { drizzleCommentsRepository } from './drizzle-comments-repository'

async function world(tx: Transaction) {
  const run = crypto.randomUUID().slice(0, 8)
  const [author, fan, banned] = await tx
    .insert(users)
    .values([
      { username: `com_a_${run}` },
      { username: `com_f_${run}`, avatarKey: 'v1' },
      { username: `com_b_${run}`, status: 'banned' },
    ])
    .returning()
  const [version] = await tx.select().from(gameVersions).where(eq(gameVersions.slug, 'wow-forever'))
  const [photo] = await tx
    .insert(photos)
    .values({
      userId: author!.id,
      gameVersionId: version!.id,
      title: 'Comments',
      status: 'published',
      mime: 'image/png',
      bytes: 1,
      width: 1920,
      height: 1080,
      uploadedAt: new Date(),
      publishedAt: new Date(),
    })
    .returning()
  const count = async () =>
    (await tx.select({ n: photos.commentsCount }).from(photos).where(eq(photos.id, photo!.id)))[0]!.n
  return { author: author!.id, fan: fan!, banned: banned!.id, photoId: photo!.id, count }
}

describe('drizzleCommentsRepository', () => {
  it('US-31.1 Q122 gives the most likes of a public capture of the author, on adding and listing', async () => {
    await withRollback(async (tx) => {
      const repo = drizzleCommentsRepository(tx)
      const w = await world(tx)
      const [version] = await tx.select().from(gameVersions).where(eq(gameVersions.slug, 'wow-forever'))
      const own = { userId: w.fan.id, gameVersionId: version!.id, mime: 'image/png', bytes: 1, width: 1, height: 1 }
      await tx.insert(photos).values([
        { ...own, status: 'published', likesCount: 40 },
        { ...own, status: 'published', likesCount: 12 },
        { ...own, status: 'hidden', likesCount: 500 }, // never counted
      ])
      expect((await repo.add({ photoId: w.photoId, userId: w.fan.id, body: 'Nice' })).authorBestLikes).toBe(40)
      expect((await repo.list(w.photoId, undefined, 5)).map((c) => c.authorBestLikes)).toEqual([40])
    })
  })

  it('US-31.1 US-31.3 US-31.4 adds, finds, edits and deletes a comment, the counter following', async () => {
    await withRollback(async (tx) => {
      const repo = drizzleCommentsRepository(tx)
      const w = await world(tx)
      const { id, createdAt } = await repo.add({ photoId: w.photoId, userId: w.fan.id, body: '<b>Nice</b>' })
      expect(await w.count()).toBe(1)
      expect(await repo.find(id)).toEqual({
        id,
        photoId: w.photoId,
        userId: w.fan.id,
        photoAuthorId: w.author,
        createdAt,
        shown: true,
        parentId: null,
        deleted: false,
      })
      const editedAt = new Date()
      await repo.edit(id, 'Nicer', editedAt)
      expect(await repo.list(w.photoId, undefined, 10)).toEqual([
        {
          id,
          parentId: null,
          deleted: false,
          body: 'Nicer',
          userId: w.fan.id,
          username: w.fan.username,
          avatarKey: 'v1',
          authorBestLikes: null, // no capture of their own
          createdAt,
          editedAt,
          likes: 0,
          liked: false,
        },
      ])
      expect(await repo.remove(id)).toBe(true)
      expect(await repo.remove(id)).toBe(false)
      expect(await w.count()).toBe(0)
      expect(await repo.find(id)).toBeNull()
      expect(await repo.accountCreatedAt(w.fan.id)).toEqual(w.fan.createdAt)
    })
  })

  it('US-31.1 lists the visible comments newest first by pages, never those of a banned account nor hidden ones', async () => {
    await withRollback(async (tx) => {
      const repo = drizzleCommentsRepository(tx)
      const w = await world(tx)
      const ids = []
      for (let n = 0; n < 3; n++) ids.push((await repo.add({ photoId: w.photoId, userId: w.fan.id, body: `${n}` })).id)
      // Same microsecond order as the inserts, whatever the clock: dates set apart
      for (const [n, id] of ids.entries())
        await tx
          .update(comments)
          .set({ createdAt: new Date(Date.UTC(2026, 10, 27, 10, n)) })
          .where(eq(comments.id, id))
      await repo.add({ photoId: w.photoId, userId: w.banned, body: 'banned' })
      const hidden = await repo.add({ photoId: w.photoId, userId: w.fan.id, body: 'hidden' })
      await tx.update(comments).set({ status: 'hidden' }).where(eq(comments.id, hidden.id))
      const first = await repo.list(w.photoId, undefined, 2)
      expect(first.map((c) => c.body)).toEqual(['2', '1'])
      const next = await repo.list(w.photoId, { createdAt: first[1]!.createdAt, id: first[1]!.id }, 2)
      expect(next.map((c) => c.body)).toEqual(['0'])
    })
  })

  it('US-31.7 likes a comment once, the counter and the liked of the reader following; hidden: not shown', async () => {
    await withRollback(async (tx) => {
      const repo = drizzleCommentsRepository(tx)
      const w = await world(tx)
      const { id } = await repo.add({ photoId: w.photoId, userId: w.fan.id, body: 'Nice' })
      expect(await repo.addLike(w.author, id)).toEqual({ changed: true, likes: 1 })
      expect(await repo.addLike(w.author, id)).toEqual({ changed: false, likes: 1 })
      expect((await repo.list(w.photoId, undefined, 5, w.author))[0]).toMatchObject({ likes: 1, liked: true })
      expect((await repo.list(w.photoId, undefined, 5, w.fan.id))[0]).toMatchObject({ likes: 1, liked: false })
      expect(await repo.removeLike(w.author, id)).toEqual({ changed: true, likes: 0 })
      expect(await repo.removeLike(w.author, id)).toEqual({ changed: false, likes: 0 })
      await tx.update(comments).set({ status: 'hidden' }).where(eq(comments.id, id))
      expect(await repo.find(id)).toMatchObject({ shown: false })
    })
  })

  it('US-31.8 lists the replies of the roots oldest first; a tombstone, then its removal with the replies', async () => {
    await withRollback(async (tx) => {
      const repo = drizzleCommentsRepository(tx)
      const w = await world(tx)
      const root = await repo.add({ photoId: w.photoId, userId: w.fan.id, body: 'Root' })
      const first = await repo.add({ photoId: w.photoId, userId: w.author, body: 'First', parentId: root.id })
      await tx
        .update(comments)
        .set({ createdAt: new Date(Date.UTC(2026, 10, 27, 10)) })
        .where(eq(comments.id, first.id))
      await repo.add({ photoId: w.photoId, userId: w.fan.id, body: 'Second', parentId: root.id })
      expect((await repo.list(w.photoId, undefined, 10)).map((c) => c.body)).toEqual(['Root'])
      expect((await repo.replies([root.id])).map((c) => [c.body, c.parentId])).toEqual([
        ['First', root.id],
        ['Second', root.id],
      ])
      expect(await repo.replyCount(root.id)).toBe(2)
      expect(await w.count()).toBe(3)
      await repo.tombstone(root.id, new Date())
      await repo.tombstone(root.id, new Date()) // once only
      expect(await w.count()).toBe(2)
      expect(await repo.find(root.id)).toMatchObject({ deleted: true, shown: false })
      expect((await repo.list(w.photoId, undefined, 10))[0]).toMatchObject({ deleted: true, body: '' })
      expect(await repo.remove(root.id)).toBe(true)
      expect(await w.count()).toBe(0)
      expect(await repo.replies([root.id])).toEqual([])
    })
  })
})
