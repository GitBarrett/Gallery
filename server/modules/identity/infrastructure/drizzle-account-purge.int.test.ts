import { eq, inArray, sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { withRollback } from '../../../../tests/db'
import type { Transaction } from '../../../db/client'
import {
  auditLog,
  bannedIdentities,
  bugReports,
  comments,
  emailTokens,
  likes,
  commentLikes,
  moderationDecisions,
  notifications,
  oauthAccounts,
  photos,
  reports,
  sanctions,
  sessions,
  userSocialLinks,
  users,
} from '../../../db/schema'
import { drizzleAccountPurge } from './drizzle-account-purge'

const DAY = 24 * 3600_000
const NOW = Date.now()
const BEFORE = new Date(NOW - 30 * DAY) // the 30 days of the grace period
const REF = 'deleted:a1b2c3d4'

// Every foreign key to users and what the purge does with it: `c` the row goes with the account, `n` it stays
// without author. A new table linked to users fails here until the purge covers it (US-09.2).
const COVERED: Record<string, 'c' | 'n'> = {
  'appeals.handled_by': 'n',
  'appeals.user_id': 'c',
  'audit_log.actor_id': 'n', // + actor_ref, pseudonymize_audit
  'beta_invites.invited_by': 'n',
  'bug_reports.user_id': 'n',
  'collections.user_id': 'c',
  'comment_likes.user_id': 'c', // + likes_count of other members' comments (T-57x)
  'comments.user_id': 'c', // + comments_count of other members' captures
  'contest_entries.user_id': 'c',
  'contest_like_signals.user_id': 'c',
  'contests.created_by': 'n', // anonymised: the contest stays, its author is gone (decision, v1.x)
  'data_exports.user_id': 'c',
  'donations.user_id': 'n',
  'downloads.user_id': 'c',
  'email_tokens.user_id': 'c',
  'follows.followed_id': 'c',
  'follows.follower_id': 'c',
  'leaderboard_snapshots.user_id': 'c',
  'legal_versions.published_by': 'n', // anonymised: the published text stays, its publisher is gone (decision, v1.x)
  'likes.user_id': 'c', // + likes_count of other members' captures
  'mfa_recovery_codes.user_id': 'c',
  'moderation_decisions.moderator_id': 'n',
  'notifications.user_id': 'c',
  'oauth_accounts.user_id': 'c',
  'photos.user_id': 'c', // + files in R2 (purgeAccountMedia), reports on them
  'reports.reporter_id': 'c', // + reports on the profile
  'sanctions.lifted_by': 'n',
  'sanctions.moderator_id': 'n',
  'sanctions.user_id': 'c', // Q109: deleted, the ban fingerprints stay (banned_identities.reason_ref set null)
  'secret_progress.user_id': 'c',
  'sessions.user_id': 'c',
  'site_settings.updated_by': 'n',
  'user_badges.user_id': 'c',
  'user_social_links.user_id': 'c',
  'username_redirects.user_id': 'c',
}

async function account(tx: Transaction, name: string, more: Partial<typeof users.$inferInsert> = {}) {
  const [row] = await tx
    .insert(users)
    .values({ email: `${name}.${NOW}@example.com`, username: `${name}_${NOW}`, ...more })
    .returning({ id: users.id })
  return row!.id
}
const capture = async (tx: Transaction, userId: string, counts: { likesCount?: number; commentsCount?: number } = {}) =>
  (
    await tx
      .insert(photos)
      .values({ userId, mime: 'image/png', bytes: 1, width: 1920, height: 1080, ...counts })
      .returning({ id: photos.id })
  )[0]!.id
const pending = (daysAgo: number) => ({
  status: 'pending_deletion',
  deletionRequestedAt: new Date(NOW - daysAgo * DAY),
})

describe('drizzleAccountPurge', () => {
  it('US-09.2 covers every foreign key to users: a new table linked to an account fails here', async () => {
    await withRollback(async (tx) => {
      const rows = await tx.execute<{ column: string; rule: string }>(sql`
        select c.conrelid::regclass::text || '.' || a.attname as column, c.confdeltype as rule
        from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
        where c.contype = 'f' and c.confrelid = 'users'::regclass`)
      expect(Object.fromEntries(Array.from(rows).map((r) => [r.column, r.rule]))).toEqual(COVERED)
    })
  })

  it('US-09.2 lists the accounts pending deletion for 30 days, and only those', async () => {
    await withRollback(async (tx) => {
      const due = await account(tx, 'due', pending(31))
      const recent = await account(tx, 'recent', pending(29))
      await account(tx, 'active')
      const repo = drizzleAccountPurge(tx)
      const listed = await repo.duePurges(BEFORE, 1000)
      expect(listed).toContain(due)
      expect(listed).not.toContain(recent)
      expect(await repo.isDue(recent, BEFORE)).toBe(false)
      expect(await repo.purge(recent, BEFORE, REF)).toBe(false)
      expect(await tx.select().from(users).where(eq(users.id, recent))).toHaveLength(1)
    })
  })

  it('US-09.2 US-09.5 deletes the account and all it owns, keeps a pseudonym in the audit log and the ban fingerprint', async () => {
    await withRollback(async (tx) => {
      const ash = await account(tx, 'ash', { ...pending(31), role: 'moderator' })
      const jaina = await account(tx, 'jaina')
      const mod = await account(tx, 'mod', { role: 'moderator' })
      const own = await capture(tx, ash)
      const other = await capture(tx, jaina, { likesCount: 2, commentsCount: 2 })
      await tx.insert(likes).values({ userId: ash, photoId: other })
      const [comment] = await tx
        .insert(comments)
        .values({ photoId: other, userId: ash, body: 'Nice' })
        .returning({ id: comments.id })
      // A reply of another member to it: gone with it, and counted off (T-57y)
      await tx.insert(comments).values({ photoId: other, userId: jaina, body: 'Thanks', parentId: comment!.id })
      await tx.insert(comments).values({ photoId: own, userId: jaina, body: 'Wow' })
      const [liked] = await tx
        .insert(comments)
        .values({ photoId: other, userId: jaina, body: 'Thanks', likesCount: 2 })
        .returning({ id: comments.id })
      await tx.insert(commentLikes).values({ userId: ash, commentId: liked!.id })
      await tx.insert(sessions).values({ idHash: `purge-${NOW}`, userId: ash, expiresAt: new Date(NOW + DAY) })
      await tx.insert(oauthAccounts).values({ userId: ash, provider: 'google', providerUserId: `g-${NOW}` })
      await tx.insert(userSocialLinks).values({ userId: ash, platform: 'twitch', handle: 'ash' })
      await tx
        .insert(emailTokens)
        .values({ userId: ash, type: 'deletion_cancel', tokenHash: `t-${NOW}`, expiresAt: new Date(NOW) })
      await tx.insert(notifications).values({ userId: ash, type: 'follow', payload: { actorIds: [jaina] } })
      const report = (reporterId: string, targetType: string, targetId: string) => ({
        reporterId,
        targetType,
        targetId,
        reason: 'spam',
        eligible: true,
      })
      const [kept] = await tx
        .insert(reports)
        .values(report(jaina, 'photo', other))
        .returning({ id: reports.id })
      await tx
        .insert(reports)
        .values([
          report(ash, 'photo', other),
          report(jaina, 'profile', ash),
          report(jaina, 'photo', own),
          report(mod, 'comment', comment!.id),
        ])
      const [ban] = await tx
        .insert(sanctions)
        .values({ userId: ash, type: 'ban', reason: 'Hate.', rule: 'hate', moderatorId: mod })
        .returning({ id: sanctions.id })
      const [given] = await tx
        .insert(sanctions)
        .values({ userId: jaina, type: 'warning', reason: 'Spam.', rule: 'spam', moderatorId: ash, liftedBy: ash })
        .returning({ id: sanctions.id })
      await tx
        .insert(bannedIdentities)
        .values({ emailHmac: `h-${NOW}`, reasonRef: ban!.id, expiresAt: new Date(NOW + DAY) })
      const [decision] = await tx
        .insert(moderationDecisions)
        .values({ targetType: 'photo', targetId: other, decision: 'published', source: 'manual', moderatorId: ash })
        .returning({ id: moderationDecisions.id })
      const [bug] = await tx
        .insert(bugReports)
        .values({ userId: ash, ipHash: 'h', category: 'other', body: 'Broken.', fingerprint: `f-${NOW}` })
        .returning({ id: bugReports.id })
      const [byAsh, onAsh, onJaina] = await tx
        .insert(auditLog)
        .values([
          { actorId: ash, action: 'user.role', targetType: 'user', targetId: jaina, after: { role: 'moderator' } },
          {
            actorId: mod,
            action: 'moderation.social_link_removed',
            targetType: 'profile',
            targetId: ash,
            before: { platform: 'twitch', handle: 'ash' },
            after: { reason: 'Insults.', rule: 'hate' },
          },
          { actorId: mod, action: 'sanction.warning', targetType: 'profile', targetId: jaina, before: null },
        ])
        .returning({ id: auditLog.id })

      expect(await drizzleAccountPurge(tx).purge(ash, BEFORE, REF)).toBe(true)

      expect(await tx.select().from(users).where(eq(users.id, ash))).toEqual([])
      expect(await tx.select().from(photos).where(eq(photos.id, own))).toEqual([])
      for (const table of [sessions, oauthAccounts, userSocialLinks, emailTokens, notifications, likes, comments])
        expect(await tx.select().from(table).where(eq(table.userId, ash))).toEqual([])
      const [counts] = await tx
        .select({ likes: photos.likesCount, comments: photos.commentsCount })
        .from(photos)
        .where(eq(photos.id, other))
      expect(counts).toEqual({ likes: 1, comments: 0 })
      const [stillLiked] = await tx
        .select({ likes: comments.likesCount })
        .from(comments)
        .where(eq(comments.id, liked!.id))
      expect(stillLiked).toEqual({ likes: 1 })
      // Reports sent by the account or on what it owned are gone; the others stay
      const left = await tx
        .select({ id: reports.id })
        .from(reports)
        .where(inArray(reports.reporterId, [ash, jaina, mod]))
      expect(left).toEqual([kept])
      expect(await tx.select().from(sanctions).where(eq(sanctions.id, ban!.id))).toEqual([]) // Q109: cascade
      expect(await tx.select().from(sanctions).where(eq(sanctions.id, given!.id))).toEqual([
        expect.objectContaining({ userId: jaina, moderatorId: null, liftedBy: null }),
      ])
      expect(
        await tx
          .select()
          .from(bannedIdentities)
          .where(eq(bannedIdentities.emailHmac, `h-${NOW}`)),
      ).toEqual([expect.objectContaining({ reasonRef: null })])
      expect(await tx.select().from(moderationDecisions).where(eq(moderationDecisions.id, decision!.id))).toEqual([
        expect.objectContaining({ moderatorId: null }),
      ])
      expect(await tx.select().from(bugReports).where(eq(bugReports.id, bug!.id))).toEqual([
        expect.objectContaining({ userId: null, body: 'Broken.' }),
      ])
      const audit = async (id: string) => (await tx.select().from(auditLog).where(eq(auditLog.id, id)))[0]
      expect(await audit(byAsh!.id)).toMatchObject({ actorId: null, actorRef: REF, targetId: jaina })
      expect(await audit(onAsh!.id)).toMatchObject({
        actorId: mod,
        actorRef: null,
        targetId: REF,
        before: { platform: 'twitch' },
        after: { reason: 'Insults.', rule: 'hate' },
      })
      expect(await audit(onJaina!.id)).toMatchObject({ actorId: mod, targetId: jaina })
    })
  })
})
