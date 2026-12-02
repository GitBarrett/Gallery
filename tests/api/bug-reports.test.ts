import { fetch } from '@nuxt/test-utils/e2e'
import { createHash } from 'node:crypto'
import { desc, eq, inArray, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb } from '../../server/db/client'
import { betaInvites, bugReports, outbox, users } from '../../server/db/schema'
import { TURNSTILE_DUMMY_TOKEN } from '../../server/modules/identity'
import { basePng } from '../builders/images'
import { startTestServer } from './server'

// Bug reports reception over HTTP and Postgres (US-60, T-54a).
process.env.NUXT_PUBLIC_SITE_URL = 'http://localhost:3000'
process.env.NUXT_FAKE_PROVIDERS = 'true'
process.env.NUXT_APP_SECRET = 'test-only-app-secret-of-32-characters-or-more'
await startTestServer()

const db = createDb(process.env.DATABASE_URL!)
const run = crypto.randomUUID().slice(0, 8)
const accounts = ['member', 'member2', 'young', 'unverified', 'spammer', 'admin'].map((name) => ({
  name,
  email: `bug.${name}.${run}@example.com`,
  username: `bug_${name}_${run}`,
  password: `a long passphrase ${run}`,
}))
const cookies: Record<string, string> = {}
const userIds: Record<string, string> = {}
const createdReportIds: string[] = []

const postJson = (path: string, body: unknown, cookie = '', ip = crypto.randomUUID()) =>
  fetch(path, {
    method: 'POST',
    headers: {
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/json',
      'cf-connecting-ip': ip,
      cookie,
    },
    body: JSON.stringify(body),
  })

const postForm = (path: string, formData: FormData, cookie = '', ip = crypto.randomUUID()) =>
  fetch(path, {
    method: 'POST',
    headers: {
      'sec-fetch-site': 'same-origin',
      'cf-connecting-ip': ip,
      cookie,
    },
    body: formData,
  })

const cookieOf = (response: Response) => (response.headers.get('set-cookie') ?? '').split(';')[0]!

beforeAll(async () => {
  const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000)
  for (const acc of accounts) {
    const token = crypto.randomUUID()
    const tokenHash = createHash('sha256').update(token).digest('hex')
    await db
      .insert(betaInvites)
      .values({ emailHmac: 'bug-reports-test', tokenHash, expiresAt: new Date(Date.now() + 3600_000) })
    await postJson('/api/auth/signup', {
      email: acc.email,
      password: acc.password,
      username: acc.username,
      termsAccepted: true,
      turnstileToken: TURNSTILE_DUMMY_TOKEN,
      inviteToken: token,
    })
    const verifiedAt = acc.name === 'unverified' ? null : new Date()
    const createdAt = acc.name === 'young' ? new Date() : twoDaysAgo
    await db
      .update(users)
      .set({
        emailVerifiedAt: verifiedAt,
        createdAt,
        ...(acc.name === 'admin' ? { role: 'admin' } : {}),
      })
      .where(eq(users.email, acc.email))
    const [row] = await db.select({ id: users.id }).from(users).where(eq(users.email, acc.email))
    userIds[acc.name] = row!.id
    cookies[acc.name] = cookieOf(await postJson('/api/auth/signin', { email: acc.email, password: acc.password }))
  }
})

afterAll(async () => {
  if (createdReportIds.length) {
    await db.delete(bugReports).where(inArray(bugReports.id, createdReportIds))
  }
  await db.delete(bugReports).where(like(bugReports.body, `%${run}%`))
  await db.delete(outbox).where(eq(outbox.topic, 'feedback'))
  await db.delete(users).where(like(users.email, `bug.%${run}@example.com`))
  await db.delete(betaInvites).where(eq(betaInvites.emailHmac, 'bug-reports-test'))
  await db.$client.end()
})

describe('bug reports (API)', () => {
  it('US-60.1 accepts multipart submission with PNG screenshot, creates queued row and feedback outbox event', async () => {
    const body = `Upload failed during screenshot preview ${run}`
    const fd = new FormData()
    fd.set('category', 'upload_failed')
    fd.set('body', body)
    fd.set('turnstileToken', TURNSTILE_DUMMY_TOKEN)
    fd.set('elapsedMs', '5000')
    fd.set('pageUrl', 'https://legendaryshots.gg/upload')
    fd.set('screenshot', new Blob([basePng()], { type: 'image/png' }), 'shot.png')

    const res = await postForm('/api/bug-reports', fd, cookies.member)
    expect(res.status).toBe(201)
    const json = await res.json()
    expect(json.reference).toMatch(/^BR-\d{4}-[0-9A-F]{4}$/)

    const [row] = await db
      .select()
      .from(bugReports)
      .where(eq(bugReports.body, body))
      .orderBy(desc(bugReports.createdAt))
      .limit(1)
    expect(row).toMatchObject({
      userId: userIds.member,
      category: 'upload_failed',
      status: 'queued',
      screenshotKey: `feedback/incoming/${row!.id}`,
    })
    createdReportIds.push(row!.id)
  })

  it('US-60.2 restricts visitors and unverified accounts to cant_sign_in', async () => {
    const forbidden = await postJson(
      '/api/bug-reports',
      {
        category: 'display',
        body: `Visitor tried display category ${run}`,
        turnstileToken: TURNSTILE_DUMMY_TOKEN,
        elapsedMs: 5000,
      },
      '',
    )
    expect(forbidden.status).toBe(403)

    const unverified = await postJson(
      '/api/bug-reports',
      {
        category: 'search',
        body: `Unverified tried search category ${run}`,
        turnstileToken: TURNSTILE_DUMMY_TOKEN,
        elapsedMs: 5000,
      },
      cookies.unverified,
    )
    expect(unverified.status).toBe(403)

    const visitorOk = await postJson(
      '/api/bug-reports',
      {
        category: 'cant_sign_in',
        body: `Visitor cannot sign in after password reset ${run}`,
        turnstileToken: TURNSTILE_DUMMY_TOKEN,
        elapsedMs: 5000,
      },
      '',
    )
    expect(visitorOk.status).toBe(201)
  })

  it('US-60.4 returns neutral 201 for honeypot or < 3s submission with no DB row', async () => {
    const marker = `bot-trap-marker-${run}-${crypto.randomUUID()}`
    const res = await postJson('/api/bug-reports', {
      category: 'cant_sign_in',
      body: `Bot filled honeypot ${marker}`,
      turnstileToken: 'invalid',
      honeypot: 'http://spam.example',
      elapsedMs: 5000,
    })
    expect(res.status).toBe(201)
    expect((await res.json()).reference).toMatch(/^BR-/)
    const rows = await db
      .select()
      .from(bugReports)
      .where(eq(bugReports.body, `Bot filled honeypot ${marker}`))
    expect(rows).toHaveLength(0)
  })

  it('US-60.3 enforces hourly rate limit and returns 429 with Retry-After', async () => {
    const ip = crypto.randomUUID()
    const first = await postJson(
      '/api/bug-reports',
      {
        category: 'cant_sign_in',
        body: `Visitor rate limit first report ${run}`,
        turnstileToken: TURNSTILE_DUMMY_TOKEN,
        elapsedMs: 5000,
      },
      '',
      ip,
    )
    expect(first.status).toBe(201)

    const second = await postJson(
      '/api/bug-reports',
      {
        category: 'cant_sign_in',
        body: `Visitor rate limit second report ${run}`,
        turnstileToken: TURNSTILE_DUMMY_TOKEN,
        elapsedMs: 5000,
      },
      '',
      ip,
    )
    expect(second.status).toBe(429)
    expect(Number(second.headers.get('retry-after'))).toBeGreaterThan(0)
  })

  it('US-60.5 links normalized duplicate within 7 days via duplicate_of', async () => {
    const uniqueText = `Filters reset when paging search ${run}`
    const first = await postJson(
      '/api/bug-reports',
      {
        category: 'search',
        body: uniqueText,
        turnstileToken: TURNSTILE_DUMMY_TOKEN,
        elapsedMs: 5000,
      },
      cookies.member2,
    )
    expect(first.status).toBe(201)

    const second = await postJson(
      '/api/bug-reports',
      {
        category: 'search',
        body: `  FILTERS   reset when paging search ${run} `,
        turnstileToken: TURNSTILE_DUMMY_TOKEN,
        elapsedMs: 5000,
      },
      cookies.member2,
    )
    expect(second.status).toBe(201)

    const rows = await db
      .select()
      .from(bugReports)
      .where(like(bugReports.body, `%reset when paging search ${run}%`))
      .orderBy(bugReports.createdAt)
    expect(rows).toHaveLength(2)
    expect(rows[1]!.status).toBe('duplicate')
    expect(rows[1]!.duplicateOf).toBe(rows[0]!.id)
  })

  it('US-60.8 blocks account with 3 spam reports and exposes blocked=true on status', async () => {
    for (let i = 0; i < 3; i++) {
      const [inserted] = await db
        .insert(bugReports)
        .values({
          userId: userIds.spammer,
          ipHash: 'h',
          category: 'other',
          body: `Spam seed ${i} ${run}`,
          fingerprint: `spam-fp-${i}-${run}`,
          status: 'spam',
        })
        .returning({ id: bugReports.id })
      createdReportIds.push(inserted!.id)
    }

    const status = await fetch('/api/bug-reports/status', { headers: { cookie: cookies.spammer } })
    expect(status.status).toBe(200)
    expect(await status.json()).toMatchObject({ blocked: true })

    const blocked = await postJson(
      '/api/bug-reports',
      {
        category: 'other',
        body: `Spammer tries submitting another report ${run}`,
        turnstileToken: TURNSTILE_DUMMY_TOKEN,
        elapsedMs: 5000,
      },
      cookies.spammer,
    )
    expect(blocked.status).toBe(403)
  })

  it('rejects polyglot SVG and oversize (>5MB) screenshots', async () => {
    const svg = new FormData()
    svg.set('category', 'display')
    svg.set('body', `Testing invalid SVG screenshot ${run}`)
    svg.set('turnstileToken', TURNSTILE_DUMMY_TOKEN)
    svg.set('elapsedMs', '5000')
    svg.set('screenshot', new Blob(['<svg></svg>'], { type: 'image/png' }), 'evil.png')
    expect((await postForm('/api/bug-reports', svg, cookies.member2)).status).toBe(400)

    const big = new FormData()
    big.set('category', 'display')
    big.set('body', `Testing oversize screenshot ${run}`)
    big.set('turnstileToken', TURNSTILE_DUMMY_TOKEN)
    big.set('elapsedMs', '5000')
    big.set('screenshot', new Blob([new Uint8Array(5_000_001)], { type: 'image/png' }), 'big.png')
    expect((await postForm('/api/bug-reports', big, cookies.member)).status).toBe(413)
  })

  it('US-60.6 triggers held status and admin email outbox when >= 30 reports exist in the last hour', async () => {
    for (let i = 0; i < 30; i++) {
      const [row] = await db
        .insert(bugReports)
        .values({
          ipHash: 'h',
          category: 'other',
          body: `Breaker seed ${i} ${run}`,
          fingerprint: `breaker-${i}-${run}`,
          status: 'sent',
        })
        .returning({ id: bugReports.id })
      createdReportIds.push(row!.id)
    }

    const res = await postJson(
      '/api/bug-reports',
      {
        category: 'cant_sign_in',
        body: `Report hitting circuit breaker ${run}`,
        turnstileToken: TURNSTILE_DUMMY_TOKEN,
        elapsedMs: 5000,
      },
      '',
    )
    expect(res.status).toBe(201)
    const [held] = await db
      .select()
      .from(bugReports)
      .where(eq(bugReports.body, `Report hitting circuit breaker ${run}`))
    expect(held!.status).toBe('held')
    createdReportIds.push(held!.id)

    const emailOutbox = await db.select().from(outbox).where(eq(outbox.topic, 'emails'))
    expect(
      emailOutbox.some(
        (e) =>
          (e.payload as { template?: string; userId?: string }).template === 'feedback_breaker' &&
          (e.payload as { userId?: string }).userId === userIds.admin,
      ),
    ).toBe(true)
  })
})
