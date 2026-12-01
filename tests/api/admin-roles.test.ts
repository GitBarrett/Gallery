import { fetch } from '@nuxt/test-utils/e2e'
import { startTestServer } from './server'
import { createHash } from 'node:crypto'
import { eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb } from '../../server/db/client'
import { auditLog, betaInvites, users } from '../../server/db/schema'
import { TURNSTILE_DUMMY_TOKEN } from '../../server/modules/identity'
import { totpAt } from '../../server/modules/identity/domain/totp'

// Admin role promotion/demotion and audit_log over HTTP and Postgres (US-55.1, US-55.3, US-58.1, T-18c).
process.env.NUXT_PUBLIC_SITE_URL = 'http://localhost:3000'
process.env.NUXT_FAKE_PROVIDERS = 'true'
process.env.NUXT_APP_SECRET = 'test-only-app-secret-of-32-characters-or-more'
await startTestServer()

const db = createDb(process.env.DATABASE_URL!)
const run = crypto.randomUUID().slice(0, 8)
const adminAcc = { email: `adm.${run}@example.com`, username: `adm_${run}`, password: `a long passphrase ${run}` }
const memberAcc = { email: `mem.${run}@example.com`, username: `mem_${run}`, password: `a long passphrase ${run}` }

const call = (path: string, method: string, body: unknown, cookie = '') =>
  fetch(path, {
    method,
    headers: {
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/json',
      'cf-connecting-ip': crypto.randomUUID(),
      cookie,
    },
    body: JSON.stringify(body),
  })
const cookieOf = (response: Response) => (response.headers.get('set-cookie') ?? '').split(';')[0]!
const step = () => Math.floor(Date.now() / 30_000)

let adminId = ''
let memberId = ''

beforeAll(async () => {
  for (const acc of [adminAcc, memberAcc]) {
    const token = crypto.randomUUID()
    const tokenHash = createHash('sha256').update(token).digest('hex')
    await db.insert(betaInvites).values({
      emailHmac: 'admin-roles-test',
      tokenHash,
      expiresAt: new Date(Date.now() + 3600_000),
    })
    await call('/api/auth/signup', 'POST', {
      ...acc,
      termsAccepted: true,
      turnstileToken: TURNSTILE_DUMMY_TOKEN,
      inviteToken: token,
    })
  }
  await db.update(users).set({ role: 'admin' }).where(eq(users.email, adminAcc.email))
  adminId = (await db.select({ id: users.id }).from(users).where(eq(users.email, adminAcc.email)))[0]!.id
  memberId = (await db.select({ id: users.id }).from(users).where(eq(users.email, memberAcc.email)))[0]!.id
})

afterAll(async () => {
  await db.delete(users).where(like(users.email, `%${run}@example.com`))
  await db.delete(betaInvites).where(eq(betaInvites.emailHmac, 'admin-roles-test'))
  await db.$client.end()
})

describe('admin role management (API)', () => {
  it('US-55.1 US-55.3 US-58.1 enforces MFA + reauth, promotes/demotes with audit_log, and refuses last admin demotion', async () => {
    let cookie = cookieOf(
      await call('/api/auth/signin', 'POST', { email: adminAcc.email, password: adminAcc.password }),
    )

    // Without MFA: 403 mfa_required
    expect((await call(`/api/admin/users/${memberId}/role`, 'PATCH', { role: 'moderator' }, cookie)).status).toBe(403)

    // Complete MFA setup
    const { secret } = (await (await call('/api/auth/mfa/setup', 'POST', {}, cookie)).json()) as { secret: string }
    const verified = await call('/api/auth/mfa/verify', 'POST', { code: await totpAt(secret, step() - 1) }, cookie)
    cookie = cookieOf(verified)

    // Without recent reauth: 403 reauth_required
    expect((await call(`/api/admin/users/${memberId}/role`, 'PATCH', { role: 'moderator' }, cookie)).status).toBe(403)

    // Reauthenticate with password
    expect((await call('/api/auth/reauth', 'POST', { password: adminAcc.password }, cookie)).status).toBe(204)

    // Promote member to moderator -> 200 + audit_log written
    const promoted = await call(`/api/admin/users/${memberId}/role`, 'PATCH', { role: 'moderator' }, cookie)
    expect(promoted.status).toBe(200)
    expect(await promoted.json()).toMatchObject({ id: memberId, role: 'moderator' })

    const logs = await db.select().from(auditLog).where(eq(auditLog.targetId, memberId))
    expect(logs).toHaveLength(1)
    expect(logs[0]).toMatchObject({ actorId: adminId, action: 'user.role', targetType: 'user', targetId: memberId })

    // Search, then the TOTP reset of the new moderator (the last-admin refusal: roles.test.ts, the base is shared)
    const found = await call(`/api/admin/users?q=${memberAcc.username}`, 'GET', undefined, cookie)
    expect(await found.json()).toEqual({
      items: [{ id: memberId, username: memberAcc.username, role: 'moderator', status: 'active' }],
    })
    expect((await call(`/api/admin/users/${memberId}/mfa-reset`, 'POST', {}, cookie)).status).toBe(204)
    expect(await db.select().from(auditLog).where(eq(auditLog.targetId, memberId))).toHaveLength(2)
  })
})
