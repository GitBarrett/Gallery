import { fetch } from '@nuxt/test-utils/e2e'
import { startTestServer } from './server'
import { createHash } from 'node:crypto'
import { and, eq, inArray, like, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb } from '../../server/db/client'
import {
  auditLog,
  betaInvites,
  comments,
  gameVersions,
  outbox,
  photos,
  reports,
  users,
  userSocialLinks,
} from '../../server/db/schema'
import { TURNSTILE_DUMMY_TOKEN } from '../../server/modules/identity'
import { totpAt } from '../../server/modules/identity/domain/totp'

// Moderation queue and decisions over HTTP and Postgres (US-52.1, US-52.2, US-58.1, T-51a).
process.env.NUXT_PUBLIC_SITE_URL = 'http://localhost:3000'
process.env.NUXT_FAKE_PROVIDERS = 'true'
process.env.NUXT_APP_SECRET = 'test-only-app-secret-of-32-characters-or-more'
await startTestServer()

const db = createDb(process.env.DATABASE_URL!)
const run = crypto.randomUUID().slice(0, 8)
const account = (name: string) => ({
  email: `modq.${name}.${run}@example.com`,
  username: `modq_${name}_${run}`,
  password: `a long passphrase ${run}`,
})
const mod = account('mod')
const author = account('author')
const photoId = crypto.randomUUID()
const commentId = crypto.randomUUID()
let cookie = ''

const call = (path: string, method: string, body?: unknown, withCookie = cookie) =>
  fetch(path, {
    method,
    headers: {
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/json',
      'cf-connecting-ip': crypto.randomUUID(),
      cookie: withCookie,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
const cookieOf = (response: Response) => (response.headers.get('set-cookie') ?? '').split(';')[0]!
const why = { reason: 'Shows a private address in the picture.', rule: 'personal_info' }

beforeAll(async () => {
  for (const acc of [mod, author]) {
    const token = crypto.randomUUID()
    const tokenHash = createHash('sha256').update(token).digest('hex')
    await db
      .insert(betaInvites)
      .values({ emailHmac: 'modq-test', tokenHash, expiresAt: new Date(Date.now() + 3600_000) })
    await call(
      '/api/auth/signup',
      'POST',
      { ...acc, termsAccepted: true, turnstileToken: TURNSTILE_DUMMY_TOKEN, inviteToken: token },
      '',
    )
  }
  await db.update(users).set({ role: 'moderator' }).where(eq(users.email, mod.email))
  const [authorRow] = await db.select({ id: users.id }).from(users).where(eq(users.email, author.email))
  const [version] = await db.select().from(gameVersions).where(eq(gameVersions.slug, 'wow-forever'))
  await db.insert(photos).values({
    id: photoId,
    userId: authorRow!.id,
    gameVersionId: version!.id,
    title: 'Reported capture',
    status: 'published',
    mime: 'image/png',
    bytes: 1,
    width: 1920,
    height: 1080,
    uploadedAt: new Date(),
    publishedAt: new Date(),
    commentsCount: 1,
  })
  await db.insert(comments).values({ id: commentId, photoId, userId: authorRow!.id, body: 'My address is…' })
  const [modRow] = await db.select({ id: users.id }).from(users).where(eq(users.email, mod.email))
  await db.insert(reports).values([
    { reporterId: modRow!.id, targetType: 'photo', targetId: photoId, reason: 'personal_info', eligible: true },
    { reporterId: modRow!.id, targetType: 'comment', targetId: commentId, reason: 'personal_info', eligible: true },
  ])

  // The moderator signs in and passes the TOTP (US-55.2)
  cookie = cookieOf(await call('/api/auth/signin', 'POST', { email: mod.email, password: mod.password }, ''))
  const { secret } = (await (await call('/api/auth/mfa/setup', 'POST', {})).json()) as { secret: string }
  cookie = cookieOf(
    await call('/api/auth/mfa/verify', 'POST', { code: await totpAt(secret, Math.floor(Date.now() / 30_000) - 1) }),
  )
})

afterAll(async () => {
  await db.delete(photos).where(eq(photos.id, photoId))
  await db.delete(users).where(like(users.email, `modq.%.${run}@example.com`))
  await db.delete(betaInvites).where(eq(betaInvites.emailHmac, 'modq-test'))
  await db.$client.end()
})

describe('moderation queue (API)', () => {
  it('US-52.1 lists the reported capture and comment with their open reports, oldest first', async () => {
    const response = await call('/api/admin/moderation/queue', 'GET')
    expect(response.status).toBe(200)
    const { items } = (await response.json()) as { items: { targetId: string; reports: unknown[]; author: string }[] }
    const mine = items.filter((i) => [photoId, commentId].includes(i.targetId))
    expect(mine).toMatchObject([
      {
        targetType: 'photo',
        targetId: photoId,
        status: 'published',
        author: author.username,
        text: 'Reported capture',
      },
      { targetType: 'comment', targetId: commentId, photoId, status: 'visible', text: 'My address is…' },
    ])
    expect(mine.map((i) => i.reports.length)).toEqual([1, 1])
  })

  it('US-52.2 US-58.1 hides the capture and the comment: reports closed, journaled, authors told why', async () => {
    const decide = (targetType: string, targetId: string) =>
      call('/api/admin/moderation/decisions', 'POST', { targetType, targetId, decision: 'hidden', ...why })
    expect((await decide('photo', photoId)).status).toBe(204)
    expect((await decide('comment', commentId)).status).toBe(204)

    const [photo] = await db.select().from(photos).where(eq(photos.id, photoId))
    expect(photo).toMatchObject({ status: 'hidden', commentsCount: 0 }) // the hidden comment no longer counts
    const open = await db
      .select()
      .from(reports)
      .where(inArray(reports.targetId, [photoId, commentId]))
    expect(open.every((r) => r.resolvedAt)).toBe(true)
    expect(
      await db
        .select()
        .from(auditLog)
        .where(inArray(auditLog.targetId, [photoId, commentId])),
    ).toHaveLength(2)
    const events = await db
      .select({ payload: outbox.payload })
      .from(outbox)
      .where(and(eq(outbox.topic, 'notifications'), sql`${outbox.payload}->>'commentId' = ${commentId}`))
    expect(events.map((e) => e.payload)).toMatchObject([
      { type: 'moderation', photoId, commentId, outcome: 'hidden', ...why, automated: false },
    ])

    const queue = (await (await call('/api/admin/moderation/queue', 'GET')).json()) as { items: { targetId: string }[] }
    expect(queue.items.filter((i) => [photoId, commentId].includes(i.targetId))).toEqual([]) // decided: out of the queue
  })

  it('US-52.2 publishes the hidden capture again, dated', async () => {
    const response = await call('/api/admin/moderation/decisions', 'POST', {
      targetType: 'photo',
      targetId: photoId,
      decision: 'published',
      ...why,
    })
    expect(response.status).toBe(204)
    const [photo] = await db.select().from(photos).where(eq(photos.id, photoId))
    expect(photo).toMatchObject({ status: 'published', publishedAt: expect.any(Date) })
  })

  it('US-52.6 finds a capture by its identifier; refuses to undo one not removed, or whose files left trash/', async () => {
    const inspected = await call(`/api/admin/moderation/photos/${photoId}`, 'GET')
    expect(await inspected.json()).toMatchObject({ targetId: photoId, status: 'published', author: author.username })
    expect((await call(`/api/admin/moderation/photos/${crypto.randomUUID()}`, 'GET')).status).toBe(404)

    const undo = () => call('/api/admin/moderation/undo', 'POST', { photoId, ...why })
    expect(await (await undo()).json()).toMatchObject({ error: { details: { reason: 'not_removed' } } })
    // Removed, but its original was never put in trash/ here (no file in the test bucket): as after the 30 days
    await db.update(photos).set({ status: 'rejected' }).where(eq(photos.id, photoId))
    expect(await (await undo()).json()).toMatchObject({ error: { details: { reason: 'trash_purged' } } })
  })

  it('US-82.6 removes an abusive link of a reported profile: journaled, the member told why', async () => {
    const [authorRow] = await db.select({ id: users.id }).from(users).where(eq(users.email, author.email))
    const [modRow] = await db.select({ id: users.id }).from(users).where(eq(users.email, mod.email))
    const userId = authorRow!.id
    await db.insert(userSocialLinks).values({ userId, platform: 'twitch', handle: 'Insults_tv' })
    await db
      .insert(reports)
      .values({ reporterId: modRow!.id, targetType: 'profile', targetId: userId, reason: 'hate', eligible: true })

    const queue = (await (await call('/api/admin/moderation/queue', 'GET')).json()) as {
      items: { targetId: string; links: unknown[] }[]
    }
    expect(queue.items.find((i) => i.targetId === userId)?.links).toEqual([
      { platform: 'twitch', handle: 'Insults_tv' },
    ])

    const remove = () =>
      call('/api/admin/moderation/social-links', 'DELETE', {
        userId,
        platform: 'twitch',
        reason: 'Links to an insulting channel.',
        rule: 'hate',
      })
    expect((await remove()).status).toBe(204)
    expect(await db.select().from(userSocialLinks).where(eq(userSocialLinks.userId, userId))).toEqual([])
    expect(
      await db
        .select()
        .from(auditLog)
        .where(and(eq(auditLog.targetId, userId), eq(auditLog.action, 'moderation.social_link_removed'))),
    ).toMatchObject([{ before: { platform: 'twitch', handle: 'Insults_tv' } }])
    const events = await db
      .select({ payload: outbox.payload })
      .from(outbox)
      .where(
        and(
          eq(outbox.topic, 'notifications'),
          sql`${outbox.payload}->>'outcome' = 'link_removed'`,
          sql`${outbox.payload}->>'userId' = ${userId}`,
        ),
      )
    expect(events).toHaveLength(1)
    expect((await remove()).status).toBe(404)
  })

  it('US-52.3 a decision that does not fit the target is refused', async () => {
    const response = await call('/api/admin/moderation/decisions', 'POST', {
      targetType: 'comment',
      targetId: commentId,
      decision: 'rejected',
      ...why,
    })
    expect(response.status).toBe(400)
  })
})
