import { and, asc, count, desc, eq, inArray, isNotNull, lt, ne, sql } from 'drizzle-orm'
import type { ContestCriteria } from '../../../../shared/contracts/contests'
import type { Db, Transaction } from '../../../db/client'
import {
  contestEntries,
  contestLikeSignals,
  contests,
  photoMetadata,
  photos,
  userBadges,
  users,
} from '../../../db/schema'
import type { ContestLifecycleStatus } from '../domain/lifecycle'
import type {
  ContestEntriesRepository,
  ContestScoringRepository,
  ContestsRepository,
  StoredContest,
} from '../application/ports'

const mapContest = (
  row: typeof contests.$inferSelect & {
    entriesCount: number
    winner?: { photoId: string; title: string; username: string } | null
  },
): StoredContest => ({
  id: row.id,
  slug: row.slug,
  titleEn: row.titleEn,
  titleFr: row.titleFr,
  descriptionEn: row.descriptionEn,
  descriptionFr: row.descriptionFr,
  theme: row.theme,
  bannerPhotoId: row.bannerPhotoId,
  bannerLuminance: row.bannerLuminance,
  criteria: (row.criteria ?? {}) as ContestCriteria,
  blindVote: row.blindVote,
  status: row.status as ContestLifecycleStatus,
  startsAt: row.startsAt,
  endsAt: row.endsAt,
  extendedOnce: row.extendedOnce,
  judgingEndsAt: row.judgingEndsAt,
  closedAt: row.closedAt,
  cancelledAt: row.cancelledAt,
  cancelReason: row.cancelReason,
  createdBy: row.createdBy,
  entriesCount: row.entriesCount,
  winner: row.winner ?? null,
})

const entriesCountSubquery = sql<number>`(
  select count(*)::int from contest_entries ce
  where ce.contest_id = ${contests.id} and ce.status = 'active'
)`

export const drizzleContestsRepository = (db: Db | Transaction): ContestsRepository => ({
  async listAll() {
    const rows = await db
      .select({ contest: contests, entriesCount: entriesCountSubquery })
      .from(contests)
      .orderBy(desc(contests.createdAt))
    return rows.map((r) => mapContest({ ...r.contest, entriesCount: r.entriesCount }))
  },

  async listPublic() {
    const rows = await db
      .select({ contest: contests, entriesCount: entriesCountSubquery })
      .from(contests)
      .where(ne(contests.status, 'draft'))
      .orderBy(desc(contests.startsAt))
    return Promise.all(
      rows.map(async (r) => {
        let winner: { photoId: string; title: string; username: string } | null = null
        if (r.contest.status === 'closed') {
          const [win] = await db
            .select({ photoId: contestEntries.photoId, title: photos.title, username: users.username })
            .from(contestEntries)
            .innerJoin(users, eq(contestEntries.userId, users.id))
            .innerJoin(photos, eq(contestEntries.photoId, photos.id))
            .where(
              and(
                eq(contestEntries.contestId, r.contest.id),
                eq(contestEntries.status, 'active'),
                eq(contestEntries.rank, 1),
              ),
            )
            .limit(1)
          if (win?.photoId) winner = { photoId: win.photoId, title: win.title ?? '', username: win.username }
        }
        return mapContest({ ...r.contest, entriesCount: r.entriesCount, winner })
      }),
    )
  },

  async findById(id) {
    const [row] = await db
      .select({ contest: contests, entriesCount: entriesCountSubquery })
      .from(contests)
      .where(eq(contests.id, id))
      .limit(1)
    return row ? mapContest({ ...row.contest, entriesCount: row.entriesCount }) : null
  },

  async findBySlug(slug) {
    const [row] = await db
      .select({ contest: contests, entriesCount: entriesCountSubquery })
      .from(contests)
      .where(eq(contests.slug, slug))
      .limit(1)
    return row ? mapContest({ ...row.contest, entriesCount: row.entriesCount }) : null
  },

  async create(input) {
    const [created] = await db
      .insert(contests)
      .values({ ...input, status: 'draft' })
      .returning()
    return mapContest({ ...created!, entriesCount: 0 })
  },

  async publish(id) {
    const [updated] = await db
      .update(contests)
      .set({ status: 'scheduled' })
      .where(and(eq(contests.id, id), eq(contests.status, 'draft')))
      .returning()
    if (!updated) return null
    return mapContest({ ...updated, entriesCount: 0 })
  },

  async update(id, patch) {
    const [updated] = await db.update(contests).set(patch).where(eq(contests.id, id)).returning()
    if (!updated) return null
    const full = await this.findById(updated.id)
    return full
  },

  async cancel(id, reason, at) {
    const [updated] = await db
      .update(contests)
      .set({ status: 'cancelled', cancelReason: reason, cancelledAt: at })
      .where(and(eq(contests.id, id), inArray(contests.status, ['draft', 'scheduled', 'open', 'judging'])))
      .returning()
    if (!updated) return null
    const released = await db
      .update(contestEntries)
      .set({ status: 'released' })
      .where(and(eq(contestEntries.contestId, id), eq(contestEntries.status, 'active')))
      .returning({ userId: contestEntries.userId })
    return {
      contest: mapContest({ ...updated, entriesCount: 0 }),
      participantIds: [...new Set(released.map((r) => r.userId))],
    }
  },

  async listPendingLifecycle() {
    const rows = await db
      .select({ contest: contests, entriesCount: entriesCountSubquery })
      .from(contests)
      .where(inArray(contests.status, ['scheduled', 'open', 'judging']))
    return rows.map((r) => mapContest({ ...r.contest, entriesCount: r.entriesCount }))
  },

  async transitionOpen(id) {
    const updated = await db
      .update(contests)
      .set({ status: 'open' })
      .where(and(eq(contests.id, id), eq(contests.status, 'scheduled')))
      .returning({ id: contests.id })
    return updated.length > 0
  },

  async transitionExtend(id, newEndsAt) {
    const updated = await db
      .update(contests)
      .set({ endsAt: newEndsAt, extendedOnce: true })
      .where(and(eq(contests.id, id), eq(contests.status, 'open'), eq(contests.extendedOnce, false)))
      .returning({ id: contests.id })
    if (updated.length === 0) return { applied: false, participantIds: [] }
    const entries = await db
      .select({ userId: contestEntries.userId })
      .from(contestEntries)
      .where(and(eq(contestEntries.contestId, id), eq(contestEntries.status, 'active')))
    return { applied: true, participantIds: [...new Set(entries.map((e) => e.userId))] }
  },

  async transitionJudging(id, judgingEndsAt) {
    const updated = await db
      .update(contests)
      .set({ status: 'judging', judgingEndsAt })
      .where(and(eq(contests.id, id), eq(contests.status, 'open')))
      .returning({ id: contests.id })
    return updated.length > 0
  },

  async transitionClose(id, closedAt) {
    const updated = await db
      .update(contests)
      .set({ status: 'closed', closedAt })
      .where(and(eq(contests.id, id), inArray(contests.status, ['open', 'judging'])))
      .returning({ id: contests.id })
    if (updated.length === 0) return { applied: false, participantIds: [] }
    const entries = await db
      .select({ id: contestEntries.id, userId: contestEntries.userId })
      .from(contestEntries)
      .where(and(eq(contestEntries.contestId, id), eq(contestEntries.status, 'active')))
      .orderBy(desc(contestEntries.score), asc(contestEntries.submittedAt), asc(contestEntries.id))

    const hasPodium = entries.length >= 3
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i]!
      const rank = i + 1
      await db.update(contestEntries).set({ rank }).where(eq(contestEntries.id, entry.id))
      await db
        .insert(userBadges)
        .values({ userId: entry.userId, badgeKey: 'contest_participant', contestId: id })
        .onConflictDoNothing()
      if (hasPodium && rank === 1) {
        await db
          .insert(userBadges)
          .values({ userId: entry.userId, badgeKey: 'contest_winner', contestId: id })
          .onConflictDoNothing()
      } else if (hasPodium && rank <= 3) {
        await db
          .insert(userBadges)
          .values({ userId: entry.userId, badgeKey: 'contest_podium', contestId: id })
          .onConflictDoNothing()
      }
    }
    return { applied: true, participantIds: [...new Set(entries.map((e) => e.userId))] }
  },

  async findWinnerContestByPhoto(photoId) {
    const [row] = await db
      .select({ slug: contests.slug, titleEn: contests.titleEn, titleFr: contests.titleFr })
      .from(contestEntries)
      .innerJoin(contests, eq(contestEntries.contestId, contests.id))
      .where(
        and(
          eq(contestEntries.photoId, photoId),
          eq(contestEntries.status, 'active'),
          eq(contestEntries.rank, 1),
          eq(contests.status, 'closed'),
        ),
      )
      .limit(1)
    return row ?? null
  },

  async contestSubscriberIds() {
    const rows = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.status, 'active'),
          isNotNull(users.emailVerifiedAt),
          sql`coalesce((${users.notificationPrefs}->>'contests')::boolean, true) = true`,
        ),
      )
    return rows.map((r) => r.id)
  },
})

export const drizzleContestEntriesRepository = (db: Db | Transaction): ContestEntriesRepository => ({
  async findContestBySlug(slug) {
    return drizzleContestsRepository(db).findBySlug(slug)
  },

  async memberProfile(userId) {
    const [row] = await db
      .select({ createdAt: users.createdAt, contestBanUntil: users.contestBanUntil })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
    return row ?? null
  },

  async hasActiveEntry(contestId, userId) {
    const [row] = await db
      .select({ id: contestEntries.id })
      .from(contestEntries)
      .where(
        and(
          eq(contestEntries.contestId, contestId),
          eq(contestEntries.userId, userId),
          eq(contestEntries.status, 'active'),
        ),
      )
      .limit(1)
    return Boolean(row)
  },

  async listMemberPhotos(userId) {
    const rows = await db
      .select({
        id: photos.id,
        userId: photos.userId,
        title: photos.title,
        status: photos.status,
        zoneId: photoMetadata.zoneId,
        gameVersionId: photos.gameVersionId,
        publishedAt: photos.publishedAt,
      })
      .from(photos)
      .leftJoin(photoMetadata, eq(photoMetadata.photoId, photos.id))
      .where(and(eq(photos.userId, userId), eq(photos.status, 'published')))
      .orderBy(desc(photos.publishedAt))
    return rows.map((r) => ({ ...r, title: r.title ?? '', gameVersionId: r.gameVersionId ?? '' }))
  },

  async activeEnteredPhotoIds(userId) {
    const rows = await db
      .select({ photoId: contestEntries.photoId })
      .from(contestEntries)
      .where(
        and(eq(contestEntries.userId, userId), eq(contestEntries.status, 'active'), isNotNull(contestEntries.photoId)),
      )
    return new Set(rows.map((r) => r.photoId!).filter(Boolean))
  },

  async findPhoto(photoId) {
    const [row] = await db
      .select({
        id: photos.id,
        userId: photos.userId,
        title: photos.title,
        status: photos.status,
        zoneId: photoMetadata.zoneId,
        gameVersionId: photos.gameVersionId,
        publishedAt: photos.publishedAt,
      })
      .from(photos)
      .leftJoin(photoMetadata, eq(photoMetadata.photoId, photos.id))
      .where(eq(photos.id, photoId))
      .limit(1)
    return row ? { ...row, title: row.title ?? '', gameVersionId: row.gameVersionId ?? '' } : null
  },

  async createEntry(contestId, userId, photoId) {
    await db.insert(contestEntries).values({ contestId, userId, photoId, status: 'active' })
  },

  async withdrawActiveEntry(contestId, userId) {
    const updated = await db
      .update(contestEntries)
      .set({ status: 'withdrawn' })
      .where(
        and(
          eq(contestEntries.contestId, contestId),
          eq(contestEntries.userId, userId),
          eq(contestEntries.status, 'active'),
        ),
      )
      .returning({ id: contestEntries.id })
    return updated.length > 0
  },

  async listContestEntries(contestId) {
    const rows = await db
      .select({
        id: contestEntries.id,
        photoId: contestEntries.photoId,
        title: photos.title,
        authorUsername: users.username,
        score: contestEntries.score,
        rank: contestEntries.rank,
        submittedAt: contestEntries.submittedAt,
      })
      .from(contestEntries)
      .innerJoin(users, eq(contestEntries.userId, users.id))
      .leftJoin(photos, eq(contestEntries.photoId, photos.id))
      .where(and(eq(contestEntries.contestId, contestId), eq(contestEntries.status, 'active')))
      .orderBy(desc(contestEntries.score), asc(contestEntries.submittedAt))
    return rows.map((r) => ({
      id: r.id,
      photoId: r.photoId,
      photoRemoved: r.photoId === null,
      title: r.photoId === null ? null : (r.title ?? ''),
      authorUsername: r.authorUsername,
      score: r.score,
      rank: r.rank,
      submittedAt: r.submittedAt,
    }))
  },
})

export const drizzleContestScoringRepository = (db: Db | Transaction): ContestScoringRepository => ({
  async findOpenEntryForPhoto(photoId) {
    const [row] = await db
      .select({ contestId: contests.id, entryId: contestEntries.id })
      .from(contestEntries)
      .innerJoin(contests, eq(contestEntries.contestId, contests.id))
      .where(and(eq(contestEntries.photoId, photoId), eq(contestEntries.status, 'active'), eq(contests.status, 'open')))
      .limit(1)
    return row ?? null
  },

  async upsertLikeSignal(input) {
    await db
      .insert(contestLikeSignals)
      .values(input)
      .onConflictDoUpdate({
        target: [contestLikeSignals.entryId, contestLikeSignals.userId],
        set: { ipHash: input.ipHash },
      })
  },

  async listOpenContestsWithEntries() {
    const open = await db
      .select({ id: contests.id, startsAt: contests.startsAt })
      .from(contests)
      .where(eq(contests.status, 'open'))
    return Promise.all(
      open.map(async (c) => {
        const entries = await db
          .select({ id: contestEntries.id, submittedAt: contestEntries.submittedAt })
          .from(contestEntries)
          .where(and(eq(contestEntries.contestId, c.id), eq(contestEntries.status, 'active')))
        return { ...c, entries }
      }),
    )
  },

  async listEntrySignals(entryId) {
    return db
      .select({ likerCreatedAt: users.createdAt, likerStatus: users.status, ipHash: contestLikeSignals.ipHash })
      .from(contestLikeSignals)
      .innerJoin(users, eq(contestLikeSignals.userId, users.id))
      .where(eq(contestLikeSignals.entryId, entryId))
  },

  async saveEntryScores(rows) {
    for (const r of rows) {
      await db
        .update(contestEntries)
        .set({ score: r.score, rank: r.rank, cheatAlert: r.cheatAlert })
        .where(eq(contestEntries.id, r.id))
    }
  },

  async purgeClosedSignalsBefore(closedBefore) {
    const closed = await db
      .select({ id: contests.id })
      .from(contests)
      .where(and(eq(contests.status, 'closed'), lt(contests.closedAt, closedBefore)))
    if (closed.length === 0) return
    await db.delete(contestLikeSignals).where(
      inArray(
        contestLikeSignals.contestId,
        closed.map((c) => c.id),
      ),
    )
  },

  async disqualifyEntry(contestId, entryId, reason) {
    const [updated] = await db
      .update(contestEntries)
      .set({ status: 'disqualified', disqualifyReason: reason, rank: null })
      .where(
        and(
          eq(contestEntries.id, entryId),
          eq(contestEntries.contestId, contestId),
          eq(contestEntries.status, 'active'),
        ),
      )
      .returning({ userId: contestEntries.userId })
    return updated ?? null
  },

  async countDisqualifications(userId) {
    const [row] = await db
      .select({ n: count() })
      .from(contestEntries)
      .where(and(eq(contestEntries.userId, userId), eq(contestEntries.status, 'disqualified')))
    return row?.n ?? 0
  },

  async setContestBanUntil(userId, until) {
    await db.update(users).set({ contestBanUntil: until }).where(eq(users.id, userId))
  },
})
