import { fetch } from '@nuxt/test-utils/e2e'
import { startTestServer } from './server'
import { createHash } from 'node:crypto'
import { eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb } from '../../server/db/client'
import { auditLog, betaInvites, siteSettings, users } from '../../server/db/schema'
import { TURNSTILE_DUMMY_TOKEN } from '../../server/modules/identity'
import { totpAt } from '../../server/modules/identity/domain/totp'

// Admin settings (reauth) and audit log consultation over HTTP and Postgres (US-56, US-58.2, T-53b).
process.env.NUXT_PUBLIC_SITE_URL = 'http://localhost:3000'
process.env.NUXT_FAKE_PROVIDERS = 'true'
process.env.NUXT_APP_SECRET = 'test-only-app-secret-of-32-characters-or-more'
await startTestServer()

const db = createDb(process.env.DATABASE_URL!)
const run = crypto.randomUUID().slice(0, 8)
const adminAcc = {
  email: `set.adm.${run}@example.com`,
  username: `set_adm_${run}`,
  password: `a long passphrase ${run}`,
}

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
  await db.insert(betaInvites).values({ emailHmac: 'set-test', tokenHash, expiresAt: new Date(Date.now() + 3600_000) })
  await call('/api/auth/signup', 'POST', {
    ...adminAcc,
    termsAccepted: true,
    turnstileToken: TURNSTILE_DUMMY_TOKEN,
    inviteToken: token,
  })
  await db.update(users).set({ role: 'admin' }).where(eq(users.email, adminAcc.email))
})

afterAll(async () => {
  await db.delete(auditLog).where(eq(auditLog.action, 'settings.update'))
  await db.delete(siteSettings).where(eq(siteSettings.key, 'display.minVisibleCount'))
  await db.delete(users).where(like(users.email, `set.%${run}@example.com`))
  await db.delete(betaInvites).where(eq(betaInvites.emailHmac, 'set-test'))
  await db.$client.end()
})

describe('admin settings & audit (API)', () => {
  it('US-56.1 US-56.2 US-58.2 updates a setting with reauth and lists it in audit_log', async () => {
    let cookie = cookieOf(
      await call('/api/auth/signin', 'POST', { email: adminAcc.email, password: adminAcc.password }),
    )
    const { secret } = (await (await call('/api/auth/mfa/setup', 'POST', {}, cookie)).json()) as { secret: string }
    cookie = cookieOf(await call('/api/auth/mfa/verify', 'POST', { code: await totpAt(secret, step() - 1) }, cookie))

    expect((await call('/api/admin/settings', 'GET', undefined, cookie)).status).toBe(200)
    expect(
      (await call('/api/admin/settings', 'PATCH', { key: 'display.minVisibleCount', value: 12 }, cookie)).status,
    ).toBe(403)

    expect((await call('/api/auth/reauth', 'POST', { password: adminAcc.password }, cookie)).status).toBe(204)
    expect(
      (await call('/api/admin/settings', 'PATCH', { key: 'display.minVisibleCount', value: 12 }, cookie)).status,
    ).toBe(204)

    const audit = (await (await call('/api/admin/audit?action=settings.update', 'GET', undefined, cookie)).json()) as {
      entries: Array<{ action: string; targetId: string }>
    }
    expect(audit.entries.some((e) => e.action === 'settings.update' && e.targetId === 'display.minVisibleCount')).toBe(
      true,
    )
  })
})
