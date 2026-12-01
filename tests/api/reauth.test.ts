import { fetch } from '@nuxt/test-utils/e2e'
import { startTestServer } from './server'
import { createHash } from 'node:crypto'
import { eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb } from '../../server/db/client'
import { betaInvites, sessions, users } from '../../server/db/schema'
import { TURNSTILE_DUMMY_TOKEN } from '../../server/modules/identity'

// Reauthentication over HTTP and Postgres (US-55.4, T-18e): POST /api/auth/reauth updates sessions.reauth_at.
process.env.NUXT_PUBLIC_SITE_URL = 'http://localhost:3000'
process.env.NUXT_FAKE_PROVIDERS = 'true'
process.env.NUXT_APP_SECRET = 'test-only-app-secret-of-32-characters-or-more'
await startTestServer()

const db = createDb(process.env.DATABASE_URL!)
const run = crypto.randomUUID().slice(0, 8)
const account = { email: `reauth.${run}@example.com`, username: `reauth_${run}`, password: `a long passphrase ${run}` }

const post = (path: string, body: unknown, cookie = '') =>
  fetch(path, {
    method: 'POST',
    headers: {
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/json',
      'cf-connecting-ip': crypto.randomUUID(),
      cookie,
    },
    body: JSON.stringify(body),
  })
const cookieOf = (response: Response) => (response.headers.get('set-cookie') ?? '').split(';')[0]!

beforeAll(async () => {
  const token = crypto.randomUUID()
  const tokenHash = createHash('sha256').update(token).digest('hex')
  await db.insert(betaInvites).values({
    emailHmac: 'reauth-test',
    tokenHash,
    expiresAt: new Date(Date.now() + 3600_000),
  })
  await post('/api/auth/signup', {
    ...account,
    termsAccepted: true,
    turnstileToken: TURNSTILE_DUMMY_TOKEN,
    inviteToken: token,
  })
})

afterAll(async () => {
  await db.delete(users).where(like(users.email, 'reauth.%@example.com'))
  await db.delete(betaInvites).where(eq(betaInvites.emailHmac, 'reauth-test'))
  await db.$client.end()
})

describe('reauthentication (API)', () => {
  it('US-55.4 updates sessions.reauth_at on valid password and refuses wrong password', async () => {
    const res = await post('/api/auth/signin', { email: account.email, password: account.password })
    const cookie = cookieOf(res)

    expect((await post('/api/auth/reauth', { password: 'wrong' }, cookie)).status).toBe(400)
    expect((await post('/api/auth/reauth', { password: account.password }, cookie)).status).toBe(204)

    const [user] = await db.select().from(users).where(eq(users.email, account.email))
    const [session] = await db.select().from(sessions).where(eq(sessions.userId, user!.id))
    expect(session!.reauthAt).not.toBeNull()
  })
})
