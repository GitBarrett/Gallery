import { eq, inArray } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { withRollback } from '../../../../tests/db'
import { moderationDecisions, reports, sanctions, users } from '../../../db/schema'
import { purgeModerationHistory } from './drizzle-retention'

const NOW = new Date('2027-06-01T03:15:00Z')
const ago = (days: number) => new Date(NOW.getTime() - days * 24 * 3600_000)

describe('purgeModerationHistory', () => {
  it('keeps moderation history one year: decisions, decided reports, ended sanctions; a ban in force stays', async () => {
    await withRollback(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ email: `ret.${Date.now()}@example.com`, username: `ret_${Date.now()}` })
        .returning({ id: users.id })
      const id = user!.id
      const decision = (createdAt: Date) => ({
        targetType: 'photo',
        targetId: crypto.randomUUID(),
        decision: 'published',
        source: 'manual',
        createdAt,
      })
      const [oldDecision, newDecision] = await tx
        .insert(moderationDecisions)
        .values([decision(ago(400)), decision(ago(300))])
        .returning({ id: moderationDecisions.id })
      const report = (resolvedAt: Date | null) => ({
        reporterId: id,
        targetType: 'photo',
        targetId: crypto.randomUUID(),
        reason: 'spam',
        eligible: true,
        resolvedAt,
      })
      const [oldReport, newReport, openReport] = await tx
        .insert(reports)
        .values([report(ago(400)), report(ago(300)), report(null)])
        .returning({ id: reports.id })
      const sanction = (more: Partial<typeof sanctions.$inferInsert>) => ({
        userId: id,
        type: 'warning',
        reason: 'Spam in the comments.',
        rule: 'spam',
        ...more,
      })
      const rows = await tx
        .insert(sanctions)
        .values([
          sanction({ createdAt: ago(400) }), // old warning: gone
          sanction({ createdAt: ago(300) }), // recent warning: kept
          sanction({ type: 'suspension', createdAt: ago(420), endsAt: ago(400) }), // over a year ago: gone
          sanction({ type: 'suspension', createdAt: ago(420), endsAt: ago(300) }), // ended within the year: kept
          sanction({ type: 'ban', createdAt: ago(800) }), // in force: kept
          sanction({ type: 'ban', createdAt: ago(800), liftedAt: ago(400) }), // lifted over a year ago: gone
        ])
        .returning({ id: sanctions.id })

      await purgeModerationHistory(tx, { now: () => NOW })

      const ids = async (table: typeof moderationDecisions | typeof reports, list: string[]) =>
        (await tx.select({ id: table.id }).from(table).where(inArray(table.id, list))).map((r) => r.id)
      expect(await ids(moderationDecisions, [oldDecision!.id, newDecision!.id])).toEqual([newDecision!.id])
      expect((await ids(reports, [oldReport!.id, newReport!.id, openReport!.id])).sort()).toEqual(
        [newReport!.id, openReport!.id].sort(),
      )
      const kept = (await tx.select({ id: sanctions.id }).from(sanctions).where(eq(sanctions.userId, id))).map(
        (r) => r.id,
      )
      expect(kept.sort()).toEqual([rows[1]!.id, rows[3]!.id, rows[4]!.id].sort())
    })
  })
})
