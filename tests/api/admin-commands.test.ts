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
    const first = await account('first')
    const second = await account('second')
    // The first-admin case needs no admin at all in the shared test database: the other admins are demoted inside a
    // transaction rolled back at the end, never seen by the test files running meanwhile (their admins kept their role)
    const rollback = new Error('rollback')
    await sql
      .begin(async (tx) => {
        await tx`update users set role = 'moderator' where role = 'admin'`
        const txSql = Object.assign(tx, { begin: (work: (s: typeof tx) => Promise<unknown>) => tx.savepoint(work) })
        const roleIn = async (id: string) => (await tx`select role from users where id = ${id}`)[0]!.role
        await promoteAdmin(txSql, { email: first.email.toUpperCase() })
        expect(await roleIn(first.id)).toBe('admin')
        expect(
          await tx`select actor_id, action, target_type, before, after from audit_log where target_id = ${first.id}`,
        ).toMatchObject([
          {
            actor_id: null,
            action: 'admin.promote',
            target_type: 'user',
            before: { role: 'user' },
            after: { role: 'admin' },
          },
        ])
        await expect(promoteAdmin(txSql, { email: second.email })).rejects.toThrow('An admin already exists')
        expect(await roleIn(second.id)).toBe('user')
        await promoteAdmin(txSql, { email: second.email, force: true })
        expect(await roleIn(second.id)).toBe('admin')
        await expect(promoteAdmin(txSql, { email: `nobody.${run}@example.com` })).rejects.toThrow('Account not found')
        throw rollback
      })
      .catch((error: unknown) => {
        if (error !== rollback) throw error
      })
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
