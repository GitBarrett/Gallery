import { fetch } from '@nuxt/test-utils/e2e'
import { startTestServer } from './server'
import { createHash } from 'node:crypto'
import { eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb } from '../../server/db/client'
import { betaInvites, gameVersions, users } from '../../server/db/schema'
import { TURNSTILE_DUMMY_TOKEN } from '../../server/modules/identity'
import { totpAt } from '../../server/modules/identity/domain/totp'

// Admin catalog (US-54, US-57.1, T-53a) over HTTP and Postgres.
process.env.NUXT_PUBLIC_SITE_URL = 'http://localhost:3000'
process.env.NUXT_FAKE_PROVIDERS = 'true'
process.env.NUXT_APP_SECRET = 'test-only-app-secret-of-32-characters-or-more'
await startTestServer()

const db = createDb(process.env.DATABASE_URL!)
const run = crypto.randomUUID().slice(0, 8)
const adminAcc = {
  email: `cat.adm.${run}@example.com`,
  username: `cat_adm_${run}`,
  password: `a long passphrase ${run}`,
}
const slug = `v-${run}`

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
const step = () => Math.floor(Date.now() / 30_000)

beforeAll(async () => {
  const token = crypto.randomUUID()
  const tokenHash = createHash('sha256').update(token).digest('hex')
  await db.insert(betaInvites).values({ emailHmac: 'cat-test', tokenHash, expiresAt: new Date(Date.now() + 3600_000) })
  await call('/api/auth/signup', 'POST', {
    ...adminAcc,
    termsAccepted: true,
    turnstileToken: TURNSTILE_DUMMY_TOKEN,
    inviteToken: token,
  })
  await db.update(users).set({ role: 'admin' }).where(eq(users.email, adminAcc.email))
})

afterAll(async () => {
  await db.delete(gameVersions).where(eq(gameVersions.slug, slug))
  await db.delete(users).where(like(users.email, `cat.%${run}@example.com`))
  await db.delete(betaInvites).where(eq(betaInvites.emailHmac, 'cat-test'))
  await db.$client.end()
})

describe('admin catalog (API)', () => {
  it('US-54.1 US-54.2 US-57.1 creates, updates, archives, and deletes a game version', async () => {
    let cookie = cookieOf(
      await call('/api/auth/signin', 'POST', { email: adminAcc.email, password: adminAcc.password }),
    )
    const { secret } = (await (await call('/api/auth/mfa/setup', 'POST', {}, cookie)).json()) as { secret: string }
    cookie = cookieOf(await call('/api/auth/mfa/verify', 'POST', { code: await totpAt(secret, step() - 1) }, cookie))

    expect(
      (await call('/api/admin/game-versions', 'POST', { slug, nameEn: 'Test', nameFr: 'Test', position: 99 }, cookie))
        .status,
    ).toBe(204)
    expect((await call(`/api/admin/game-versions/${slug}`, 'PATCH', { archived: true }, cookie)).status).toBe(204)
    expect((await call(`/api/admin/game-versions/${slug}`, 'DELETE', undefined, cookie)).status).toBe(204)
    expect((await call('/api/admin/zones/review', 'GET', undefined, cookie)).status).toBe(200)
  })
})
