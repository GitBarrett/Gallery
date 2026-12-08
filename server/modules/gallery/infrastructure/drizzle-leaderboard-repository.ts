import { and, asc, count, desc, eq, gte, sql } from 'drizzle-orm'
import type { LeaderboardPeriod } from '../../../../shared/contracts/leaderboard'
import type { Db, Transaction } from '../../../db/client'
import { gameVersions, leaderboardSnapshots, photoMetadata, photos, users, zones } from '../../../db/schema'
import type { LeaderboardRepository, LeaderboardSnapshotRow } from '../application/leaderboard'

const SNAPSHOT_MAX_RANK = 200
const PERIODS: readonly LeaderboardPeriod[] = ['week', 'month', 'all']

function cutoffFor(period: LeaderboardPeriod, now: Date): Date | null {
  if (period === 'week') return new Date(now.getTime() - 7 * 24 * 60 * 60_000)
  if (period === 'month') return new Date(now.getTime() - 30 * 24 * 60 * 60_000)
  return null
}

export const drizzleLeaderboardRepository = (db: Db | Transaction): LeaderboardRepository => ({
  async readSnapshot(period, versionSlug, limit): Promise<{ totalInPeriod: number; items: LeaderboardSnapshotRow[] }> {
    const rows = await db
      .select({
        rank: leaderboardSnapshots.rank,
        totalInPeriod: leaderboardSnapshots.totalInPeriod,
        id: photos.id,
        title: photos.title,
        width: photos.width,
        height: photos.height,
        authorUsername: users.username,
        zoneSlug: zones.slug,
        zoneNameEn: zones.nameEn,
        zoneNameFr: zones.nameFr,
        likes: leaderboardSnapshots.likes,
        publishedAt: photos.publishedAt,
      })
      .from(leaderboardSnapshots)
      .innerJoin(photos, eq(leaderboardSnapshots.photoId, photos.id))
      .innerJoin(users, eq(photos.userId, users.id))
      .leftJoin(photoMetadata, eq(photoMetadata.photoId, photos.id))
      .leftJoin(zones, eq(zones.id, photoMetadata.zoneId))
      .where(
        and(
          eq(leaderboardSnapshots.period, period),
          eq(leaderboardSnapshots.versionSlug, versionSlug),
          eq(photos.status, 'published'),
        ),
      )
      .orderBy(asc(leaderboardSnapshots.rank))
      .limit(limit)

    const totalInPeriod = rows[0]?.totalInPeriod ?? 0
    return {
      totalInPeriod,
      items: rows.map((r) => ({
        rank: r.rank,
        id: r.id,
        title: r.title ?? '',
        width: r.width,
        height: r.height,
        author: { username: r.authorUsername },
        zone: r.zoneSlug ? { slug: r.zoneSlug, nameEn: r.zoneNameEn!, nameFr: r.zoneNameFr! } : null,
        likes: r.likes,
        publishedAt: r.publishedAt ?? new Date(0),
      })),
    }
  },

  async readUserBest(period, versionSlug, userId) {
    const [row] = await db
      .select({
        photoId: leaderboardSnapshots.photoId,
        title: photos.title,
        rank: leaderboardSnapshots.rank,
        likes: leaderboardSnapshots.likes,
      })
      .from(leaderboardSnapshots)
      .innerJoin(photos, eq(leaderboardSnapshots.photoId, photos.id))
      .where(
        and(
          eq(leaderboardSnapshots.period, period),
          eq(leaderboardSnapshots.versionSlug, versionSlug),
          eq(leaderboardSnapshots.userId, userId),
          eq(photos.status, 'published'),
        ),
      )
      .orderBy(asc(leaderboardSnapshots.rank))
      .limit(1)
    if (!row) return null
    return { photoId: row.photoId, title: row.title ?? '', rank: row.rank, likes: row.likes }
  },

  async recomputeSnapshots(now) {
    const versions = await db.select({ id: gameVersions.id, slug: gameVersions.slug }).from(gameVersions)
    const scopes: Array<{ slug: string; versionId?: string }> = [
      { slug: 'all' },
      ...versions.map((v) => ({ slug: v.slug, versionId: v.id })),
    ]

    for (const period of PERIODS) {
      const cutoff = cutoffFor(period, now)
      for (const scope of scopes) {
        const conditions = [eq(photos.status, 'published')]
        if (cutoff) conditions.push(gte(photos.publishedAt, cutoff))
        if (scope.versionId) conditions.push(eq(photos.gameVersionId, scope.versionId))

        const [totalRow] = await db
          .select({ n: count() })
          .from(photos)
          .where(and(...conditions))
        const totalInPeriod = totalRow?.n ?? 0

        const ranked = await db
          .select({
            photoId: photos.id,
            userId: photos.userId,
            likes: photos.likesCount,
          })
          .from(photos)
          .where(and(...conditions))
          .orderBy(desc(photos.likesCount), asc(photos.publishedAt), asc(photos.id))
          .limit(SNAPSHOT_MAX_RANK)

        await db
          .delete(leaderboardSnapshots)
          .where(and(eq(leaderboardSnapshots.period, period), eq(leaderboardSnapshots.versionSlug, scope.slug)))

        if (ranked.length > 0) {
          await db.insert(leaderboardSnapshots).values(
            ranked.map((r, index) => ({
              period,
              versionSlug: scope.slug,
              photoId: r.photoId,
              userId: r.userId,
              rank: index + 1,
              likes: r.likes,
              totalInPeriod,
              computedAt: now,
            })),
          )
        }
      }
    }
    // Keep SQL import used cleanly if needed
    void sql`1`
  },
})
