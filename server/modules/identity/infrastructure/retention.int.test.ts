import { inArray } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { withRollback } from '../../../../tests/db'
import { auditLog, betaInvites, waitlistEntries } from '../../../db/schema'
import { purgeEndedInvites, purgeOldAudit, purgeWaitlist } from './drizzle-identity-repository'

const DAY = 24 * 3600_000
const ago = (days: number) => new Date(Date.now() - days * DAY)

describe('identity retention (T-57a)', () => {
  it('deletes audit entries past 2 years through purge_audit_log, never a younger one', async () => {
    await withRollback(async (tx) => {
      const entry = (createdAt: Date) => ({ action: 'user.role', targetType: 'user', targetId: 'x', createdAt })
      const [old, young] = await tx
        .insert(auditLog)
        .values([entry(ago(2 * 365 + 2)), entry(ago(2 * 365 - 2))])
        .returning({ id: auditLog.id })
      await purgeOldAudit(tx)
      const left = await tx
        .select({ id: auditLog.id })
        .from(auditLog)
        .where(inArray(auditLog.id, [old!.id, young!.id]))
      expect(left).toEqual([{ id: young!.id }])
    })
  })

  it('deletes invitations 30 days after their use or expiry', async () => {
    await withRollback(async (tx) => {
      const invite = (expiresAt: Date, usedAt: Date | null) => ({
        emailHmac: 'retention-test',
        tokenHash: crypto.randomUUID(),
        expiresAt,
        usedAt,
      })
      const rows = await tx
        .insert(betaInvites)
        .values([
          invite(ago(10), ago(31)), // used over 30 days ago: gone
          invite(ago(31), null), // expired over 30 days ago: gone
          invite(ago(10), ago(29)), // used recently: kept
          invite(ago(29), null), // expired recently: kept
          invite(new Date(Date.now() + DAY), null), // still valid: kept
        ])
        .returning({ id: betaInvites.id })
      await purgeEndedInvites(tx, { now: () => new Date() })
      const left = await tx
        .select({ id: betaInvites.id })
        .from(betaInvites)
        .where(
          inArray(
            betaInvites.id,
            rows.map((r) => r.id),
          ),
        )
      expect(left.map((r) => r.id).sort()).toEqual([rows[2]!.id, rows[3]!.id, rows[4]!.id].sort())
    })
  })

  it('deletes the waitlist of before the opening 3 months after it, nothing before or without an opening (Q111)', async () => {
    await withRollback(async (tx) => {
      const rows = await tx
        .insert(waitlistEntries)
        .values([
          { email: `w1-${crypto.randomUUID()}@example.com`, locale: 'en', createdAt: ago(100) },
          { email: `w2-${crypto.randomUUID()}@example.com`, locale: 'fr', createdAt: ago(10) }, // after the opening
        ])
        .returning({ id: waitlistEntries.id })
      const left = async () =>
        (
          await tx
            .select({ id: waitlistEntries.id })
            .from(waitlistEntries)
            .where(
              inArray(
                waitlistEntries.id,
                rows.map((r) => r.id),
              ),
            )
        ).length
      const clock = { now: () => new Date() }
      await purgeWaitlist(tx, clock, null)
      await purgeWaitlist(tx, clock, ago(80)) // opened under 3 months ago
      expect(await left()).toBe(2)
      await purgeWaitlist(tx, clock, ago(95))
      expect(await left()).toBe(1)
    })
  })
})
