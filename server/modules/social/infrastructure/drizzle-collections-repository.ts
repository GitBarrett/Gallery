import { and, count, desc, eq, lt, sql } from 'drizzle-orm'
import type { Db, Transaction } from '../../../db/client'
import { collectionPhotos, collections, photoMetadata, photos, users, zones } from '../../../db/schema'
import type {
  CollectionPhotoRow,
  CollectionsRepository,
  CollectionSummaryRow,
  StoredCollection,
} from '../application/ports'

export const drizzleCollectionsRepository = (db: Db | Transaction): CollectionsRepository => ({
  async countByUser(userId) {
    const [row] = await db.select({ n: count() }).from(collections).where(eq(collections.userId, userId))
    return row?.n ?? 0
  },

  async findOwnerByUsername(username) {
    const [row] = await db
      .select({ id: users.id, username: users.username })
      .from(users)
      .where(and(sql`lower(${users.username}) = lower(${username})`, eq(users.status, 'active')))
      .limit(1)
    return row ?? null
  },

  async listByUser(userId, publicOnly): Promise<CollectionSummaryRow[]> {
    const rows = await db
      .select({
        id: collections.id,
        name: collections.name,
        description: collections.description,
        isPublic: collections.isPublic,
        createdAt: collections.createdAt,
        photoCount: sql<number>`(
          select count(*)::int from collection_photos cp
          join photos p on p.id = cp.photo_id
          where cp.collection_id = ${collections.id}
            and p.status = 'published'
        )`,
        coverPhotoId: sql<string | null>`(
          select cp.photo_id from collection_photos cp
          join photos p on p.id = cp.photo_id
          where cp.collection_id = ${collections.id}
            and p.status = 'published'
          order by cp.added_at desc
          limit 1
        )`,
      })
      .from(collections)
      .where(
        publicOnly
          ? and(eq(collections.userId, userId), eq(collections.isPublic, true))
          : eq(collections.userId, userId),
      )
      .orderBy(desc(collections.createdAt))
    return rows
  },

  async create(input): Promise<StoredCollection> {
    const [created] = await db
      .insert(collections)
      .values({
        userId: input.userId,
        name: input.name,
        description: input.description,
        isPublic: input.isPublic,
      })
      .returning()
    const [owner] = await db.select({ username: users.username }).from(users).where(eq(users.id, input.userId)).limit(1)
    return {
      id: created!.id,
      userId: created!.userId,
      ownerUsername: owner?.username ?? '',
      name: created!.name,
      description: created!.description,
      isPublic: created!.isPublic,
      createdAt: created!.createdAt,
    }
  },

  async findById(id): Promise<StoredCollection | null> {
    const [row] = await db
      .select({
        id: collections.id,
        userId: collections.userId,
        ownerUsername: users.username,
        name: collections.name,
        description: collections.description,
        isPublic: collections.isPublic,
        createdAt: collections.createdAt,
      })
      .from(collections)
      .innerJoin(users, eq(collections.userId, users.id))
      .where(eq(collections.id, id))
      .limit(1)
    return row ?? null
  },

  async update(id, patch): Promise<StoredCollection | null> {
    const [updated] = await db
      .update(collections)
      .set({
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.isPublic !== undefined ? { isPublic: patch.isPublic } : {}),
        updatedAt: new Date(),
      })
      .where(eq(collections.id, id))
      .returning()
    if (!updated) return null
    const [owner] = await db
      .select({ username: users.username })
      .from(users)
      .where(eq(users.id, updated.userId))
      .limit(1)
    return {
      id: updated.id,
      userId: updated.userId,
      ownerUsername: owner?.username ?? '',
      name: updated.name,
      description: updated.description,
      isPublic: updated.isPublic,
      createdAt: updated.createdAt,
    }
  },

  async delete(id) {
    const deleted = await db.delete(collections).where(eq(collections.id, id)).returning({ id: collections.id })
    return deleted.length > 0
  },

  async countPhotos(collectionId) {
    const [row] = await db
      .select({ n: count() })
      .from(collectionPhotos)
      .where(eq(collectionPhotos.collectionId, collectionId))
    return row?.n ?? 0
  },

  async isPublicPhoto(photoId) {
    const [row] = await db
      .select({ id: photos.id })
      .from(photos)
      .where(and(eq(photos.id, photoId), eq(photos.status, 'published')))
      .limit(1)
    return Boolean(row)
  },

  async addPhoto(collectionId, photoId) {
    await db.insert(collectionPhotos).values({ collectionId, photoId }).onConflictDoNothing()
  },

  async removePhoto(collectionId, photoId) {
    const deleted = await db
      .delete(collectionPhotos)
      .where(and(eq(collectionPhotos.collectionId, collectionId), eq(collectionPhotos.photoId, photoId)))
      .returning({ photoId: collectionPhotos.photoId })
    return deleted.length > 0
  },

  async listPhotos(collectionId, query): Promise<CollectionPhotoRow[]> {
    const conditions = [eq(collectionPhotos.collectionId, collectionId), eq(photos.status, 'published')]
    if (query.after) conditions.push(lt(collectionPhotos.addedAt, query.after))
    const rows = await db
      .select({
        id: photos.id,
        title: photos.title,
        width: photos.width,
        height: photos.height,
        authorUsername: users.username,
        zoneSlug: zones.slug,
        zoneNameEn: zones.nameEn,
        zoneNameFr: zones.nameFr,
        likes: photos.likesCount,
        publishedAt: photos.publishedAt,
        addedAt: collectionPhotos.addedAt,
      })
      .from(collectionPhotos)
      .innerJoin(photos, eq(collectionPhotos.photoId, photos.id))
      .innerJoin(users, eq(photos.userId, users.id))
      .leftJoin(photoMetadata, eq(photoMetadata.photoId, photos.id))
      .leftJoin(zones, eq(zones.id, photoMetadata.zoneId))
      .where(and(...conditions))
      .orderBy(desc(collectionPhotos.addedAt))
      .limit(query.limit)

    return rows.map((row) => ({
      id: row.id,
      title: row.title ?? '',
      width: row.width,
      height: row.height,
      author: { username: row.authorUsername },
      zone: row.zoneSlug ? { slug: row.zoneSlug, nameEn: row.zoneNameEn!, nameFr: row.zoneNameFr! } : null,
      likes: row.likes,
      publishedAt: row.publishedAt ?? row.addedAt,
      addedAt: row.addedAt,
    }))
  },
})
