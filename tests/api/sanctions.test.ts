import { fetch } from '@nuxt/test-utils/e2e'
import { startTestServer } from './server'
import { createHash } from 'node:crypto'
import { eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb } from '../../server/db/client'
import { auditLog, betaInvites, gameVersions, photos, sanctions, users } from '../../server/db/schema'
import { TURNSTILE_DUMMY_TOKEN } from '../../server/modules/identity'
import { totpAt } from '../../server/modules/identity/domain/totp'

// Warnings and suspensions over HTTP and Postgres (US-53.1, US-53.2, T-52a): a suspended member reads but no longer
// posts, likes, comments or reports, until the end or an early lift.
process.env.NUXT_PUBLIC_SITE_URL = 'http://localhost:3000'
process.env.NUXT_FAKE_PROVIDERS = 'true'
process.env.NUXT_APP_SECRET = 'test-only-app-secret-of-32-characters-or-more'
await startTestServer()

const db = createDb(process.env.DATABASE_URL!)
const run = crypto.randomUUID().slice(0, 8)
const account = (name: string) => ({
  email: `sanct.${name}.${run}@example.com`,
  username: `sanct_${name}_${run}`,
  password: `a long passphrase ${run}`,
})
const mod = account('mod')
const member = account('member')
const photoId = crypto.randomUUID()
const cookies = { mod: '', member: '' }
let memberId = ''

const call = (path: string, method: string, as: keyof typeof cookies, body?: unknown) =>
  fetch(path, {
    method,
    headers: {
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/json',
      'cf-connecting-ip': crypto.randomUUID(),
      cookie: cookies[as],
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
const cookieOf = (response: Response) => (response.headers.get('set-cookie') ?? '').split(';')[0]!
const reasonOf = async (response: Response) =>
  ((await response.json()) as { error: { details?: { reason?: string } } }).error.details?.reason

/** What a suspended member may no longer do (US-53.2): like, comment, report, upload. */
const posting = () => [
  call(`/api/photos/${photoId}/like`, 'PUT', 'member'),
  call(`/api/photos/${photoId}/comments`, 'POST', 'member', { body: 'Nice', turnstileToken: TURNSTILE_DUMMY_TOKEN }),
  call('/api/reports', 'POST', 'member', { targetType: 'photo', targetId: photoId, reason: 'spam' }),
  call('/api/photos/upload-url', 'POST', 'member', {
    contentType: 'image/png',
    bytes: 1000,
    width: 1920,
    height: 1080,
  }),
]

beforeAll(async () => {
  for (const acc of [mod, member]) {
    const token = crypto.randomUUID()
    const tokenHash = createHash('sha256').update(token).digest('hex')
    await db
      .insert(betaInvites)
      .values({ emailHmac: 'sanct-test', tokenHash, expiresAt: new Date(Date.now() + 3600_000) })
    await fetch('/api/auth/signup', {
      method: 'POST',
      headers: {
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        'cf-connecting-ip': crypto.randomUUID(),
      },
      body: JSON.stringify({ ...acc, termsAccepted: true, turnstileToken: TURNSTILE_DUMMY_TOKEN, inviteToken: token }),
    })
    await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.email, acc.email))
  }
  await db.update(users).set({ role: 'moderator' }).where(eq(users.email, mod.email))
  const [modRow] = await db.select({ id: users.id }).from(users).where(eq(users.email, mod.email))
  memberId = (await db.select({ id: users.id }).from(users).where(eq(users.email, member.email)))[0]!.id
  const [version] = await db.select().from(gameVersions).where(eq(gameVersions.slug, 'wow-forever'))
  await db.insert(photos).values({
    id: photoId,
    userId: modRow!.id,
    gameVersionId: version!.id,
    title: 'Sanctions',
    status: 'published',
    mime: 'image/png',
    bytes: 1,
    width: 1920,
    height: 1080,
    uploadedAt: new Date(),
    publishedAt: new Date(),
  })
  for (const [as, acc] of [
    ['mod', mod],
    ['member', member],
  ] as const)
    cookies[as] = cookieOf(await call('/api/auth/signin', 'POST', as, { email: acc.email, password: acc.password }))
  const { secret } = (await (await call('/api/auth/mfa/setup', 'POST', 'mod', {})).json()) as { secret: string }
  const code = await totpAt(secret, Math.floor(Date.now() / 30_000) - 1)
  cookies.mod = cookieOf(await call('/api/auth/mfa/verify', 'POST', 'mod', { code }))
})

afterAll(async () => {
  await db.delete(photos).where(eq(photos.id, photoId))
  await db.delete(users).where(like(users.email, `sanct.%.${run}@example.com`))
  await db.delete(betaInvites).where(eq(betaInvites.emailHmac, 'sanct-test'))
  await db.$client.end()
})

describe('sanctions (API)', () => {
  it('US-53.1 US-53.2 a suspended member reads but no longer posts, likes, comments or reports', async () => {
    const why = { reason: 'Insults in every comment.', rule: 'hate' }
    expect(
      (
        await call('/api/admin/moderation/sanctions', 'POST', 'mod', {
          type: 'suspension',
          userId: memberId,
          days: 7,
          ...why,
        })
      ).status,
    ).toBe(204)
    const [sanction] = await db.select().from(sanctions).where(eq(sanctions.userId, memberId))
    expect(sanction).toMatchObject({ type: 'suspension', ...why })
    expect(await db.select().from(auditLog).where(eq(auditLog.targetId, memberId))).toHaveLength(1)

    for (const response of await Promise.all(posting())) {
      expect(response.status).toBe(403)
      expect(await reasonOf(response)).toBe('suspended')
    }
    expect((await call(`/api/photos/${photoId}`, 'GET', 'member')).status).toBe(200) // reading stays
    expect((await call('/api/me', 'GET', 'member')).status).toBe(200)
  })

  it('US-53.2 the end of the suspension gives everything back at once, before the hourly cron', async () => {
    await db
      .update(users)
      .set({ suspendedUntil: new Date(Date.now() - 1000) })
      .where(eq(users.id, memberId))
    expect((await call(`/api/photos/${photoId}/like`, 'PUT', 'member')).status).toBe(200)
  })

  it('US-53.1 a suspension lifted early by a moderator', async () => {
    await db
      .update(users)
      .set({ status: 'suspended', suspendedUntil: new Date(Date.now() + 86_400_000) })
      .where(eq(users.id, memberId))
    const comment = () =>
      call(`/api/photos/${photoId}/comments`, 'POST', 'member', {
        body: 'Sorry',
        turnstileToken: TURNSTILE_DUMMY_TOKEN,
      })
    expect(await reasonOf(await comment())).toBe('suspended')
    const lifted = await call('/api/admin/moderation/sanctions/lift', 'POST', 'mod', {
      userId: memberId,
      reason: 'Apologised in the forum.',
    })
    expect(lifted.status).toBe(204)
    expect((await comment()).status).toBe(201)
  })
})
