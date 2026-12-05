import { and, asc, eq, lte, sql } from 'drizzle-orm'
import type { Db, Transaction } from '../../../db/client'
import { users } from '../../../db/schema'
import type { AccountPurgeRepository } from '../application/account-purge'

const due = (before: Date) => and(eq(users.status, 'pending_deletion'), lte(users.deletionRequestedAt, before))

/**
 * Purge of an account (US-09.2, Q109). The foreign keys do most of it: everything the account owns goes with it
 * (cascade), its traces as staff keep a NULL author (set null); `account-purge.int.test.ts` fails when a table linked
 * to `users` is not covered. Here, what no key carries: counters of other members' captures, reports whose target
 * disappears, and the audit log, rewritten by `pseudonymize_audit` (migration 0030, the only write allowed on it).
 */
export const drizzleAccountPurge = (db: Db | Transaction): AccountPurgeRepository => ({
  async duePurges(before, limit) {
    const rows = await db
      .select({ id: users.id })
      .from(users)
      .where(due(before))
      .orderBy(asc(users.deletionRequestedAt))
      .limit(limit)
    return rows.map((r) => r.id)
  },
  async isDue(userId, before) {
    const [row] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, userId), due(before)))
    return row !== undefined
  },
  purge: (userId, before, ref) =>
    db.transaction(async (tx) => {
      const [row] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, userId), due(before)))
        .for('update')
      if (!row) return false
      const id = sql`${userId}::uuid`
      await tx.execute(sql`
        update photos set likes_count = likes_count - 1
        where id in (select photo_id from likes where user_id = ${id}) and user_id <> ${id}`)
      await tx.execute(sql`
        update comments set likes_count = likes_count - 1
        where id in (select comment_id from comment_likes where user_id = ${id}) and user_id <> ${id}`)
      // Its comments go, and the replies of others to them (cascade, T-57y): every one still counted
      await tx.execute(sql`
        update photos p set comments_count = p.comments_count - c.n
        from (select photo_id, count(*)::int as n from comments
              where (user_id = ${id} or parent_id in (select id from comments where user_id = ${id}))
                and status = 'visible' and deleted_at is null
              group by photo_id) c
        where p.id = c.photo_id and p.user_id <> ${id}`)
      // Reports on the profile, its captures and the comments that go with them: nothing left to judge
      await tx.execute(sql`
        delete from reports
        where (target_type = 'profile' and target_id = ${id})
           or (target_type = 'photo' and target_id in (select id from photos where user_id = ${id}))
           or (target_type = 'comment' and target_id in (
                select id from comments
                where user_id = ${id} or photo_id in (select id from photos where user_id = ${id})
                   or parent_id in (select id from comments where user_id = ${id})))`)
      await tx.execute(sql`select pseudonymize_audit(${id}, ${ref})`)
      await tx.delete(users).where(eq(users.id, userId))
      return true
    }),
})
