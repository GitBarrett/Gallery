import { fetch } from '@nuxt/test-utils/e2e'
import { startTestServer } from './server'
import { createHash } from 'node:crypto'
import { eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb } from '../../server/db/client'
import { betaInvites, gameVersions, photos, reports, users } from '../../server/db/schema'
import { TURNSTILE_DUMMY_TOKEN } from '../../server/modules/identity'

// Content and profile reports over HTTP and Postgres (US-51, T-50).
process.env.NUXT_PUBLIC_SITE_URL = 'http://localhost:3000'
process.env.NUXT_FAKE_PROVIDERS = 'true'
process.env.NUXT_APP_SECRET = 'test-only-app-secret-of-32-characters-or-more'
await startTestServer()

const db = createDb(process.env.DATABASE_URL!)
const run = crypto.randomUUID().slice(0, 8)
const accounts = ['author', 'young', 'r1', 'r2', 'r3'].map((name) => ({
  name,
  email: `rep.${name}.${run}@example.com`,
  username: `rep_${name}_${run}`,
  password: `a long passphrase ${run}`,
}))
const cookies: Record<string, string> = {}
let photoId = ''
let authorId = ''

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
  const eightDaysAgo = new Date(Date.now() - 8 * 86_400_000)
  for (const acc of accounts) {
    const token = crypto.randomUUID()
    const tokenHash = createHash('sha256').update(token).digest('hex')
    await db
      .insert(betaInvites)
      .values({ emailHmac: 'reports-test', tokenHash, expiresAt: new Date(Date.now() + 3600_000) })
    await post('/api/auth/signup', {
      email: acc.email,
      password: acc.password,
      username: acc.username,
      termsAccepted: true,
      turnstileToken: TURNSTILE_DUMMY_TOKEN,
      inviteToken: token,
    })
    await db
      .update(users)
      .set({ emailVerifiedAt: acc.name === 'young' ? new Date() : eightDaysAgo })
      .where(eq(users.email, acc.email))
    cookies[acc.name] = cookieOf(await post('/api/auth/signin', { email: acc.email, password: acc.password }))
  }
  authorId = (await db.select({ id: users.id }).from(users).where(eq(users.email, accounts[0]!.email)))[0]!.id
  photoId = crypto.randomUUID()
  const [version] = await db.select().from(gameVersions).where(eq(gameVersions.slug, 'wow-forever'))
  await db.insert(photos).values({
    id: photoId,
    userId: authorId,
    gameVersionId: version!.id,
    title: 'Report target',
    status: 'published',
    width: 1280,
    height: 720,
    bytes: 1000,
    mime: 'image/png',
    uploadedAt: new Date(),
    publishedAt: new Date(),
  })
})

afterAll(async () => {
  await db.delete(reports).where(eq(reports.targetId, photoId))
  await db.delete(photos).where(eq(photos.id, photoId))
  await db.delete(users).where(like(users.email, `rep.%${run}@example.com`))
  await db.delete(betaInvites).where(eq(betaInvites.emailHmac, 'reports-test'))
  await db.$client.end()
})

describe('reports (API)', () => {
  it('US-51.1 US-51.2 US-51.3 refuses own content, ignores duplicates, and auto-hides after 3 eligible reports', async () => {
    expect(
      (await post('/api/reports', { targetType: 'photo', targetId: photoId, reason: 'spam' }, cookies.author)).status,
    ).toBe(403)

    const report = (as: keyof typeof cookies) =>
      post('/api/reports', { targetType: 'photo', targetId: photoId, reason: 'nudity' }, cookies[as])
    const status = async () =>
      (await db.select({ status: photos.status }).from(photos).where(eq(photos.id, photoId)))[0]!.status
    // A young account (verified < 7 days), two eligible ones and a repeated report: still published
    for (const as of ['young', 'r1', 'r1', 'r2'] as const) expect((await report(as)).status).toBe(204)
    expect(await status()).toBe('published')
    expect(await db.select().from(reports).where(eq(reports.targetId, photoId))).toHaveLength(3)

    // The third eligible report hides the capture
    expect((await report('r3')).status).toBe(204)
    const [row] = await db.select({ status: photos.status }).from(photos).where(eq(photos.id, photoId))
    expect(row!.status).toBe('hidden')
  })
})
