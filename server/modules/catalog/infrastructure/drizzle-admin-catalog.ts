import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm'
import type { Db } from '../../../db/client'
import { gameVersions, photoMetadata, photos, zones } from '../../../db/schema'
import type { AdminCatalogRepository } from '../application/admin-catalog'

export const drizzleAdminCatalogRepository = (db: Db): AdminCatalogRepository => ({
  async listAllGameVersions() {
    return db
      .select({
        slug: gameVersions.slug,
        nameEn: gameVersions.nameEn,
        nameFr: gameVersions.nameFr,
        position: gameVersions.position,
        archived: gameVersions.archived,
      })
      .from(gameVersions)
      .orderBy(asc(gameVersions.position))
  },
  async createGameVersion(v) {
    const rows = await db
      .insert(gameVersions)
      .values({ ...v, archived: false })
      .onConflictDoNothing()
      .returning({ slug: gameVersions.slug })
    return rows.length > 0
  },
  async updateGameVersion(slug, patch) {
    const rows = await db
      .update(gameVersions)
      .set(patch)
      .where(eq(gameVersions.slug, slug))
      .returning({ slug: gameVersions.slug })
    return rows.length > 0
  },
  async deleteGameVersion(slug) {
    const [existing] = await db.select({ id: gameVersions.id }).from(gameVersions).where(eq(gameVersions.slug, slug))
    if (!existing) return 'not_found'
    const [used] = await db.select({ id: photos.id }).from(photos).where(eq(photos.gameVersionId, existing.id)).limit(1)
    if (used) return 'has_photos'
    await db.delete(gameVersions).where(eq(gameVersions.id, existing.id))
    return 'deleted'
  },
  async listCustomZones() {
    const rows = await db
      .select({
        zoneCustom: photoMetadata.zoneCustom,
        count: sql<number>`count(*)::int`,
      })
      .from(photoMetadata)
      .where(and(sql`${photoMetadata.zoneCustom} is not null`, isNull(photoMetadata.zoneId)))
      .groupBy(photoMetadata.zoneCustom)
      .orderBy(desc(sql`count(*)`))
      .limit(100)
    return rows.filter((r): r is { zoneCustom: string; count: number } => Boolean(r.zoneCustom))
  },
  async mergeCustomZone(zoneCustom, targetSlug) {
    const [zone] = await db.select({ id: zones.id }).from(zones).where(eq(zones.slug, targetSlug))
    if (!zone) return false
    await db
      .update(zones)
      .set({
        aliases: sql`case when ${zoneCustom} = any(${zones.aliases}) then ${zones.aliases} else array_append(${zones.aliases}, ${zoneCustom}) end`,
      })
      .where(eq(zones.id, zone.id))
    await db
      .update(photoMetadata)
      .set({ zoneId: zone.id }) // the typed text stays: it is part of the search document
      .where(and(eq(photoMetadata.zoneCustom, zoneCustom), isNull(photoMetadata.zoneId)))
    return true
  },
  async createZone({ slug, nameEn, nameFr, fromCustom }) {
    const [inserted] = await db
      .insert(zones)
      .values({ slug, nameEn, nameFr, status: 'active', aliases: [] })
      .onConflictDoNothing()
      .returning({ id: zones.id })
    if (!inserted) return false
    if (fromCustom) {
      await db
        .update(photoMetadata)
        .set({ zoneId: inserted.id })
        .where(and(eq(photoMetadata.zoneCustom, fromCustom), isNull(photoMetadata.zoneId)))
    }
    return true
  },
})
