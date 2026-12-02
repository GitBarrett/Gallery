import { fetch } from '@nuxt/test-utils/e2e'
import { startTestServer } from './server'
import { createHash } from 'node:crypto'
import { eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb } from '../../server/db/client'
import { auditLog, betaInvites, users, waitlistEntries } from '../../server/db/schema'
import { TURNSTILE_DUMMY_TOKEN } from '../../server/modules/identity'
import { totpAt } from '../../server/modules/identity/domain/totp'

// Admin invites & waitlist promotion over HTTP and Postgres (US-56.4, US-56.5, T-53c).
process.env.NUXT_PUBLIC_SITE_URL = 'http://localhost:3000'
process.env.NUXT_FAKE_PROVIDERS = 'true'
process.env.NUXT_APP_SECRET = 'test-only-app-secret-of-32-characters-or-more'
await startTestServer()

const db = createDb(process.env.DATABASE_URL!)
const run = crypto.randomUUID().slice(0, 8)
const adminAcc = {
  email: `inv.adm.${run}@example.com`,
  username: `inv_adm_${run}`,
  password: `a long passphrase ${run}`,
}
const waitEmail = `inv.wait.${run}@example.com`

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
  await db.insert(betaInvites).values({ emailHmac: 'inv-test', tokenHash, expiresAt: new Date(Date.now() + 3600_000) })
  await call('/api/auth/signup', 'POST', {
    ...adminAcc,
    termsAccepted: true,
    turnstileToken: TURNSTILE_DUMMY_TOKEN,
    inviteToken: token,
  })
  await db.update(users).set({ role: 'admin' }).where(eq(users.email, adminAcc.email))
  await db.insert(waitlistEntries).values({ id: crypto.randomUUID(), email: waitEmail, locale: 'en' })
})

afterAll(async () => {
  await db.delete(auditLog).where(eq(auditLog.action, 'admin.invite'))
  await db.delete(waitlistEntries).where(eq(waitlistEntries.email, waitEmail))
  await db.delete(users).where(like(users.email, `inv.%${run}@example.com`))
  await db.delete(betaInvites).where(eq(betaInvites.emailHmac, 'inv-test'))
  await db.$client.end()
})

describe('admin invites & waitlist (API)', () => {
  it('US-56.4 US-56.5 invites by email and promotes a waitlist entry', async () => {
    let cookie = cookieOf(
      await call('/api/auth/signin', 'POST', { email: adminAcc.email, password: adminAcc.password }),
    )
    const { secret } = (await (await call('/api/auth/mfa/setup', 'POST', {}, cookie)).json()) as { secret: string }
    cookie = cookieOf(await call('/api/auth/mfa/verify', 'POST', { code: await totpAt(secret, step() - 1) }, cookie))

    expect(
      (await call('/api/admin/invites', 'POST', { email: `direct.${run}@example.com`, locale: 'en' }, cookie)).status,
    ).toBe(200)

    const wl = (await (await call('/api/admin/waitlist', 'GET', undefined, cookie)).json()) as {
      entries: Array<{ id: string; email: string }>
    }
    const entry = wl.entries.find((e) => e.email === waitEmail)
    expect(entry).toBeDefined()
    expect((await call(`/api/admin/waitlist/${entry!.id}/promote`, 'POST', {}, cookie)).status).toBe(200)
  })
})
