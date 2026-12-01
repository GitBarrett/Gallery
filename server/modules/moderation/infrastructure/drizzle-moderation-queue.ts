import { and, asc, count, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import type { ReportReason, ReportTarget } from '../../../../shared/domain/reports'
import type { SocialPlatform } from '../../../../shared/domain/social-links'
import type { Db, Transaction } from '../../../db/client'
import {
  auditLog,
  bannedIdentities,
  comments,
  moderationDecisions,
  photos,
  oauthAccounts,
  reports,
  sanctions,
  sessions,
  users,
  userSocialLinks,
} from '../../../db/schema'
import type { ModerationQueueRepository, QueueItem, QueueReport } from '../application/ports'
import { setCommentStatus } from './comment-status'

const key = (targetType: string, targetId: string) => `${targetType}:${targetId}`

export const drizzleModerationQueue = (db: Db | Transaction): ModerationQueueRepository => ({
  async listQueue(limit) {
    const open = await db
      .select({
        targetType: reports.targetType,
        targetId: reports.targetId,
        reason: reports.reason,
        comment: reports.comment,
        eligible: reports.eligible,
        createdAt: reports.createdAt,
      })
      .from(reports)
      .where(isNull(reports.resolvedAt))
      .orderBy(asc(reports.createdAt))
      .limit(limit * 5) // shortcut: the 500 oldest open reports; a paginated queue when the moderators fall behind
    const reportsOf = new Map<string, QueueReport[]>()
    for (const r of open) {
      const list = reportsOf.get(key(r.targetType, r.targetId)) ?? []
      list.push({ reason: r.reason as ReportReason, comment: r.comment, eligible: r.eligible, createdAt: r.createdAt })
      reportsOf.set(key(r.targetType, r.targetId), list)
    }
    const reported = (type: ReportTarget) => open.filter((r) => r.targetType === type).map((r) => r.targetId)

    const photoRows = await db
      .select({
        id: photos.id,
        title: photos.title,
        status: photos.status,
        authorId: photos.userId,
        author: users.username,
        createdAt: photos.createdAt,
      })
      .from(photos)
      .innerJoin(users, eq(users.id, photos.userId))
      .where(or(eq(photos.status, 'pending_review'), inArray(photos.id, reported('photo'))))
      .orderBy(asc(photos.createdAt))
      .limit(limit)
    const commentRows = await db
      .select({
        id: comments.id,
        body: comments.body,
        photoId: comments.photoId,
        status: comments.status,
        authorId: comments.userId,
        author: users.username,
        createdAt: comments.createdAt,
      })
      .from(comments)
      .innerJoin(users, eq(users.id, comments.userId))
      .where(inArray(comments.id, reported('comment')))
      .orderBy(asc(comments.createdAt))
      .limit(limit)
    const profileIds = reported('profile')
    const profileRows = profileIds.length
      ? await db
          .select({ id: users.id, author: users.username, status: users.status, createdAt: users.createdAt })
          .from(users)
          .where(inArray(users.id, profileIds))
      : []
    const linkRows = profileIds.length
      ? await db
          .select({
            userId: userSocialLinks.userId,
            platform: userSocialLinks.platform,
            handle: userSocialLinks.handle,
          })
          .from(userSocialLinks)
          .where(inArray(userSocialLinks.userId, profileIds))
      : []
    const photoIds = photoRows.map((p) => p.id)
    const autos = photoIds.length
      ? await db
          .select({ targetId: moderationDecisions.targetId, scores: moderationDecisions.scores })
          .from(moderationDecisions)
          .where(
            and(
              eq(moderationDecisions.targetType, 'photo'),
              eq(moderationDecisions.source, 'auto'),
              inArray(moderationDecisions.targetId, photoIds),
            ),
          )
      : []
    const scoresOf = new Map(autos.map((a) => [a.targetId, a.scores as Record<string, unknown> | null]))

    const item = (
      targetType: ReportTarget,
      row: { id: string; status: string; authorId: string; author: string; createdAt: Date },
      photoId: string | null,
      text: string | null,
    ): QueueItem => {
      const list = reportsOf.get(key(targetType, row.id)) ?? []
      return {
        targetType,
        targetId: row.id,
        status: row.status,
        authorId: row.authorId,
        authorUsername: row.author,
        photoId,
        text,
        since: list[0]?.createdAt ?? row.createdAt,
        scores: targetType === 'photo' ? (scoresOf.get(row.id) ?? null) : null,
        reports: list,
        links: linkRows
          .filter((l) => targetType === 'profile' && l.userId === row.id)
          .map(({ platform, handle }) => ({ platform: platform as SocialPlatform, handle })),
      }
    }
    return [
      ...photoRows.map((p) => item('photo', p, p.id, p.title)),
      ...commentRows.map((c) => item('comment', c, c.photoId, c.body)),
      ...profileRows.map((u) => item('profile', { ...u, authorId: u.id }, null, null)),
    ]
      .sort((a, b) => a.since.getTime() - b.since.getTime())
      .slice(0, limit)
  },

  async findCapture(photoId) {
    const [row] = await db
      .select({
        status: photos.status,
        title: photos.title,
        authorId: photos.userId,
        author: users.username,
        createdAt: photos.createdAt,
      })
      .from(photos)
      .innerJoin(users, eq(users.id, photos.userId))
      .where(eq(photos.id, photoId))
    if (!row) return null
    const [auto] = await db
      .select({ scores: moderationDecisions.scores })
      .from(moderationDecisions)
      .where(and(eq(moderationDecisions.targetId, photoId), eq(moderationDecisions.source, 'auto')))
    const open = await db
      .select({
        reason: reports.reason,
        comment: reports.comment,
        eligible: reports.eligible,
        createdAt: reports.createdAt,
      })
      .from(reports)
      .where(and(eq(reports.targetType, 'photo'), eq(reports.targetId, photoId), isNull(reports.resolvedAt)))
      .orderBy(asc(reports.createdAt))
    return {
      targetType: 'photo',
      targetId: photoId,
      status: row.status,
      authorId: row.authorId,
      authorUsername: row.author,
      photoId,
      text: row.title,
      since: open[0]?.createdAt ?? row.createdAt,
      scores: (auto?.scores as Record<string, unknown> | null) ?? null,
      reports: open.map((r) => ({ ...r, reason: r.reason as ReportReason })),
      links: [],
    }
  },

  async findTarget(targetType, targetId) {
    const [row] =
      targetType === 'photo'
        ? await db
            .select({ authorId: photos.userId, status: photos.status, photoId: photos.id })
            .from(photos)
            .where(eq(photos.id, targetId))
        : targetType === 'comment'
          ? await db
              .select({ authorId: comments.userId, status: comments.status, photoId: comments.photoId })
              .from(comments)
              .where(eq(comments.id, targetId))
          : await db
              .select({ authorId: users.id, status: users.status, photoId: sql<null>`null` })
              .from(users)
              .where(eq(users.id, targetId))
    return row ?? null
  },

  async setPhotoStatus(photoId, status, at) {
    await db
      .update(photos)
      .set({
        status,
        ...(status === 'published'
          ? { publishedAt: sql`coalesce(${photos.publishedAt}, ${at.toISOString()}::timestamptz)` }
          : {}),
      })
      .where(eq(photos.id, photoId))
  },

  async setCommentStatus(commentId, status) {
    await setCommentStatus(db, commentId, status)
  },

  async resolveReports(targetType, targetId, at) {
    await db
      .update(reports)
      .set({ resolvedAt: at })
      .where(and(eq(reports.targetType, targetType), eq(reports.targetId, targetId), isNull(reports.resolvedAt)))
  },

  async publishedCount(userId) {
    const [row] = await db
      .select({ n: count() })
      .from(photos)
      .where(and(eq(photos.userId, userId), eq(photos.status, 'published')))
    return row?.n ?? 0
  },

  async removeSocialLink(userId, platform) {
    const [gone] = await db
      .delete(userSocialLinks)
      .where(and(eq(userSocialLinks.userId, userId), eq(userSocialLinks.platform, platform)))
      .returning({ handle: userSocialLinks.handle })
    return gone?.handle ?? null
  },

  async recordSanction(sanction) {
    const [row] = await db.insert(sanctions).values(sanction).returning({ id: sanctions.id })
    return row!.id
  },

  async accountIdentities(userId) {
    const [account] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId))
    const oauth = await db
      .select({ provider: oauthAccounts.provider, subject: oauthAccounts.providerUserId })
      .from(oauthAccounts)
      .where(eq(oauthAccounts.userId, userId))
    return { email: account?.email ?? null, oauth }
  },

  async banAccount(userId, at) {
    await db.update(users).set({ status: 'banned', suspendedUntil: null }).where(eq(users.id, userId))
    await db
      .update(sessions)
      .set({ revokedAt: at })
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
  },

  async recordBannedIdentity(row) {
    await db.insert(bannedIdentities).values(row)
  },

  async liftBan(userId, at, by) {
    await db.update(users).set({ status: 'active' }).where(eq(users.id, userId))
    const lifted = await db
      .update(sanctions)
      .set({ liftedAt: at, liftedBy: by })
      .where(and(eq(sanctions.userId, userId), eq(sanctions.type, 'ban'), isNull(sanctions.liftedAt)))
      .returning({ id: sanctions.id })
    if (lifted.length)
      await db.delete(bannedIdentities).where(
        inArray(
          bannedIdentities.reasonRef,
          lifted.map((l) => l.id),
        ),
      )
  },

  async suspendAccount(userId, until) {
    await db.update(users).set({ status: 'suspended', suspendedUntil: until }).where(eq(users.id, userId))
  },

  async liftSuspension(userId, at, by) {
    await db.update(users).set({ status: 'active', suspendedUntil: null }).where(eq(users.id, userId))
    await db
      .update(sanctions)
      .set({ liftedAt: at, liftedBy: by })
      .where(and(eq(sanctions.userId, userId), eq(sanctions.type, 'suspension'), isNull(sanctions.liftedAt)))
  },

  async writeAudit(entry) {
    await db.insert(auditLog).values(entry)
  },
})
