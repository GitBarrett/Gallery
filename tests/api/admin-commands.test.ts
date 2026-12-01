import { eq, inArray, like } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { createDb } from '../../server/db/client'
import { auditLog, mfaRecoveryCodes, sessions, users } from '../../server/db/schema'
import { parseArgs, promoteAdmin, resetStaffMfa } from '../../scripts/admin.mjs'

// `pnpm admin:promote` and `pnpm admin:reset-mfa` on Postgres (US-55.4, US-55.5, T-18e).
const db = createDb(process.env.DATABASE_URL!)
const sql = db.$client
const run = crypto.randomUUID().slice(0, 8)

async function account(name: string, more: Partial<typeof users.$inferInsert> = {}) {
  const [row] = await db
    .insert(users)
    .values({
      email: `admincmd.${name}.${run}@example.com`,
      username: `admincmd_${name}_${run}`,
      termsAcceptedAt: new Date(),
      termsVersion: 'v',
      ...more,
    })
    .returning({ id: users.id, email: users.email })
  return row!
}

const auditOf = (userId: string) => db.select().from(auditLog).where(eq(auditLog.targetId, userId))
const roleOf = async (id: string) =>
  (await db.select({ role: users.role }).from(users).where(eq(users.id, id)))[0]!.role

afterAll(async () => {
  const ids = (
    await db
      .select({ id: users.id })
      .from(users)
      .where(like(users.email, `admincmd.%.${run}@example.com`))
  ).map((u) => u.id)
  if (ids.length) await db.delete(users).where(inArray(users.id, ids))
  await sql.end()
})

describe('admin commands', () => {
  it('US-55.4 promotes an account to admin and writes the audit_log; refused while an admin exists, unless --force', async () => {
    // The shared test database may already hold admins: the first-admin case runs with none left
    const others = await db.select({ id: users.id }).from(users).where(eq(users.role, 'admin'))
    if (others.length) await db.update(users).set({ role: 'moderator' }).where(eq(users.role, 'admin'))
    try {
      const first = await account('first')
      await promoteAdmin(sql, { email: first.email.toUpperCase() })
      expect(await roleOf(first.id)).toBe('admin')
      expect(await auditOf(first.id)).toMatchObject([
        {
          actorId: null,
          action: 'admin.promote',
          targetType: 'user',
          before: { role: 'user' },
          after: { role: 'admin' },
        },
      ])

      const second = await account('second')
      await expect(promoteAdmin(sql, { email: second.email })).rejects.toThrow('An admin already exists')
      expect(await roleOf(second.id)).toBe('user')
      await promoteAdmin(sql, { email: second.email, force: true })
      expect(await roleOf(second.id)).toBe('admin')
      await expect(promoteAdmin(sql, { email: `nobody.${run}@example.com` })).rejects.toThrow('Account not found')
    } finally {
      await db
        .update(users)
        .set({ role: 'user' })
        .where(like(users.email, `admincmd.%.${run}@example.com`))
      if (others.length)
        await db
          .update(users)
          .set({ role: 'admin' })
          .where(
            inArray(
              users.id,
              others.map((o) => o.id),
            ),
          )
    }
  })

  it('US-55.5 resets the TOTP and the recovery codes, revokes every session and writes the audit_log', async () => {
    const mod = await account('mod', {
      role: 'moderator',
      mfaTotpSecretEnc: 'sealed',
      mfaEnabledAt: new Date(),
      mfaLastStep: 42,
    })
    await db.insert(mfaRecoveryCodes).values({ userId: mod.id, codeHash: `h-${run}` })
    const later = new Date(Date.now() + 86_400_000)
    await db.insert(sessions).values([
      { idHash: `a-${run}`, userId: mod.id, lastSeenAt: new Date(), expiresAt: later },
      { idHash: `b-${run}`, userId: mod.id, lastSeenAt: new Date(), expiresAt: later },
    ])

    await resetStaffMfa(sql, { email: mod.email })

    const [user] = await db.select().from(users).where(eq(users.id, mod.id))
    expect(user).toMatchObject({ mfaTotpSecretEnc: null, mfaEnabledAt: null, mfaLastStep: null })
    expect(await db.select().from(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, mod.id))).toEqual([])
    const open = await db.select().from(sessions).where(eq(sessions.userId, mod.id))
    expect(open.every((s) => s.revokedAt)).toBe(true)
    expect(await auditOf(mod.id)).toMatchObject([{ action: 'admin.reset_mfa', actorId: null }])
  })

  it('US-55.4 reads the command and its email, refuses an unknown command or a missing email', () => {
    expect(parseArgs(['promote', '--email', 'ash@example.com', '--force'])).toEqual({
      command: 'promote',
      email: 'ash@example.com',
      force: true,
    })
    expect(() => parseArgs(['demote', '--email', 'ash@example.com'])).toThrow('Unknown command')
    expect(() => parseArgs(['reset-mfa', '--email', '--force'])).toThrow('Missing --email')
  })
})
