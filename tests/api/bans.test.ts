import { fetch } from '@nuxt/test-utils/e2e'
import { startTestServer } from './server'
import { createHash } from 'node:crypto'
import { eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb } from '../../server/db/client'
import { auditLog, bannedIdentities, betaInvites, sanctions, users } from '../../server/db/schema'
import { TURNSTILE_DUMMY_TOKEN } from '../../server/modules/identity'
import { totpAt } from '../../server/modules/identity/domain/totp'

// Bans over HTTP and Postgres (US-53.3, US-53.4, US-53.5, T-52b): an admin past the TOTP and a reauthentication bans;
// the member is out at once, and its email signs up no more, even once the account is gone.
process.env.NUXT_PUBLIC_SITE_URL = 'http://localhost:3000'
process.env.NUXT_FAKE_PROVIDERS = 'true'
process.env.NUXT_APP_SECRET = 'test-only-app-secret-of-32-characters-or-more'
await startTestServer()

const db = createDb(process.env.DATABASE_URL!)
const run = crypto.randomUUID().slice(0, 8)
const account = (name: string) => ({
  email: `ban.${name}.${run}@example.com`,
  username: `ban_${name}_${run}`,
  password: `a long passphrase ${run}`,
})
const admin = account('admin')
const target = account('target')
const other = account('other')
const cookies: Record<string, string> = {}
const why = { reason: 'Repeated hate after a suspension.', rule: 'hate' }

const call = (path: string, method: string, as?: string, body?: unknown) =>
  fetch(path, {
    method,
    headers: {
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/json',
      'cf-connecting-ip': crypto.randomUUID(),
      cookie: as ? (cookies[as] ?? '') : '',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
const cookieOf = (response: Response) => (response.headers.get('set-cookie') ?? '').split(';')[0]!
const idOf = async (email: string) =>
  (await db.select({ id: users.id }).from(users).where(eq(users.email, email)))[0]!.id

async function signup(acc: { email: string; username: string; password: string }) {
  const token = crypto.randomUUID()
  const tokenHash = createHash('sha256').update(token).digest('hex')
  await db.insert(betaInvites).values({ emailHmac: 'ban-test', tokenHash, expiresAt: new Date(Date.now() + 3600_000) })
  const body = { ...acc, termsAccepted: true, turnstileToken: TURNSTILE_DUMMY_TOKEN, inviteToken: token }
  return call('/api/auth/signup', 'POST', undefined, body)
}

beforeAll(async () => {
  for (const acc of [admin, target, other]) await signup(acc)
  await db.update(users).set({ role: 'admin' }).where(eq(users.email, admin.email))
  for (const [as, acc] of Object.entries({ admin, target, other }))
    cookies[as] = cookieOf(
      await call('/api/auth/signin', 'POST', undefined, { email: acc.email, password: acc.password }),
    )
  const { secret } = (await (await call('/api/auth/mfa/setup', 'POST', 'admin', {})).json()) as { secret: string }
  const code = await totpAt(secret, Math.floor(Date.now() / 30_000) - 1)
  cookies.admin = cookieOf(await call('/api/auth/mfa/verify', 'POST', 'admin', { code }))
  expect((await call('/api/auth/reauth', 'POST', 'admin', { password: admin.password })).status).toBe(204)
})

afterAll(async () => {
  await db.delete(users).where(like(users.email, `ban.%.${run}@example.com`))
  await db.delete(betaInvites).where(eq(betaInvites.emailHmac, 'ban-test'))
  await db.$client.end()
})

describe('bans (API)', () => {
  it('US-53.3 US-53.5 the banned member is out at once; once the account is gone, its email signs up no more', async () => {
    const targetId = await idOf(target.email)
    expect((await call('/api/me', 'GET', 'target')).status).toBe(200)
    expect((await call('/api/admin/moderation/ban', 'POST', 'admin', { userId: targetId, ...why })).status).toBe(204)
    expect((await call('/api/me', 'GET', 'target')).status).toBe(401)
    expect(
      (await call('/api/auth/signin', 'POST', undefined, { email: target.email, password: target.password })).status,
    ).not.toBe(204)

    const [ban] = await db.select().from(sanctions).where(eq(sanctions.userId, targetId))
    const [identity] = await db.select().from(bannedIdentities).where(eq(bannedIdentities.reasonRef, ban!.id))
    expect(identity!.emailHmac).toMatch(/^[0-9a-f]{64}$/)

    // The account purged (T-55b): its fingerprint stays, and a new sign-up with the email is refused neutrally
    await db.delete(users).where(eq(users.id, targetId))
    expect((await signup(target)).status).toBe(204)
    expect(await db.select().from(users).where(eq(users.email, target.email))).toEqual([])
    expect(await db.select().from(auditLog).where(eq(auditLog.targetId, identity!.emailHmac!))).toMatchObject([
      { action: 'signup.refused_banned' },
    ])
  })

  it('US-53.4 an admin lifts a ban: the member signs in again', async () => {
    const otherId = await idOf(other.email)
    expect((await call('/api/admin/moderation/ban', 'POST', 'admin', { userId: otherId, ...why })).status).toBe(204)
    const lifted = await call('/api/admin/moderation/ban/lift', 'POST', 'admin', {
      userId: otherId,
      reason: 'Appeal accepted.',
    })
    expect(lifted.status).toBe(204)
    expect(
      (await call('/api/auth/signin', 'POST', undefined, { email: other.email, password: other.password })).status,
    ).toBe(204)
  })
})
