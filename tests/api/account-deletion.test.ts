import { fetch } from '@nuxt/test-utils/e2e'
import { startTestServer } from './server'
import { createHash } from 'node:crypto'
import { and, eq, like, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb } from '../../server/db/client'
import { betaInvites, emailTokens, outbox, users } from '../../server/db/schema'
import { TURNSTILE_DUMMY_TOKEN } from '../../server/modules/identity'

// Account deletion asked from the account, then cancelled by its link (US-09.1, US-09.3, US-09.4, T-55a).
process.env.NUXT_PUBLIC_SITE_URL = 'http://localhost:3000'
process.env.NUXT_FAKE_PROVIDERS = 'true'
process.env.NUXT_APP_SECRET = 'test-only-app-secret-of-32-characters-or-more'
await startTestServer()

const db = createDb(process.env.DATABASE_URL!)
const run = crypto.randomUUID().slice(0, 8)
const member = { email: `del.${run}@example.com`, username: `del_${run}`, password: `a long passphrase ${run}` }
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')

const call = (path: string, method: string, body?: unknown, cookie = '') =>
  fetch(path, {
    method,
    headers: {
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/json',
      'cf-connecting-ip': crypto.randomUUID(),
      cookie,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
const cookieOf = (response: Response) => (response.headers.get('set-cookie') ?? '').split(';')[0]!
const signin = async () =>
  cookieOf(await call('/api/auth/signin', 'POST', { email: member.email, password: member.password }))
const userId = async () => (await db.select({ id: users.id }).from(users).where(eq(users.email, member.email)))[0]!.id

beforeAll(async () => {
  const token = crypto.randomUUID()
  await db
    .insert(betaInvites)
    .values({ emailHmac: 'del-test', tokenHash: sha256(token), expiresAt: new Date(Date.now() + 3600_000) })
  await call('/api/auth/signup', 'POST', {
    ...member,
    termsAccepted: true,
    turnstileToken: TURNSTILE_DUMMY_TOKEN,
    inviteToken: token,
  })
  await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.email, member.email))
})

afterAll(async () => {
  await db.delete(users).where(like(users.email, `del.%${run}@example.com`))
  await db.delete(betaInvites).where(eq(betaInvites.emailHmac, 'del-test'))
  await db.$client.end()
})

describe('account deletion (API)', () => {
  it('US-09.1 US-09.3 US-09.4 asks a reauthentication, signs out and hides the account, then the link restores it', async () => {
    const cookie = await signin()
    const refused = await call('/api/me/deletion', 'POST', undefined, cookie)
    expect(refused.status).toBe(403)
    expect((await refused.json()).error.details).toMatchObject({ reason: 'reauth_required' })

    expect((await call('/api/auth/reauth', 'POST', { password: member.password }, cookie)).status).toBe(204)
    expect((await call('/api/me/deletion', 'POST', undefined, cookie)).status).toBe(204)
    const id = await userId()
    expect((await db.select({ status: users.status }).from(users).where(eq(users.id, id)))[0]!.status).toBe(
      'pending_deletion',
    )
    const mail = await db
      .select({ payload: outbox.payload })
      .from(outbox)
      .where(and(eq(outbox.topic, 'emails'), sql`${outbox.payload}->>'userId' = ${id}`))
    expect(mail.map((m) => (m.payload as { template: string }).template)).toContain('deletion_cancel')

    // Signed out everywhere, unable to sign in, its profile gone (US-09.3)
    expect((await call('/api/me', 'GET', undefined, cookie)).status).toBe(401)
    expect((await call('/api/auth/signin', 'POST', { email: member.email, password: member.password })).status).toBe(
      401,
    )
    expect((await call(`/api/users/${member.username}`, 'GET')).status).toBe(404)

    // The link of the email (created by the emails consumer) restores the account (US-09.4)
    const token = crypto.randomUUID()
    await db.insert(emailTokens).values({
      userId: id,
      type: 'deletion_cancel',
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + 86_400_000),
    })
    expect((await call('/api/auth/deletion/cancel', 'POST', { token })).status).toBe(204)
    expect((await call('/api/auth/deletion/cancel', 'POST', { token })).status).toBe(400)
    const again = await signin()
    expect((await call('/api/me', 'GET', undefined, again)).status).toBe(200)
    expect((await call(`/api/users/${member.username}`, 'GET')).status).toBe(200)
  })
})
