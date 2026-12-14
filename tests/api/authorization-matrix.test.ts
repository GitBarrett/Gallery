import { fetch } from '@nuxt/test-utils/e2e'
import { startTestServer } from './server'
import { createHash } from 'node:crypto'
import { eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb } from '../../server/db/client'
import { betaInvites, users } from '../../server/db/schema'
import { TURNSTILE_DUMMY_TOKEN } from '../../server/modules/identity'
import { totpAt } from '../../server/modules/identity/domain/totp'
import { ROUTES } from '../authorization-matrix'

// Authorization matrix generated from the route inventory (08-securite.md § 4 and annexe B, T-18a): each route as a
// visitor, as a member and as a moderator (before the TOTP). Only the authorization is checked: an empty body may still be refused with 400.
process.env.NUXT_PUBLIC_SITE_URL = 'http://localhost:3000'
process.env.NUXT_FAKE_PROVIDERS = 'true'
process.env.NUXT_APP_SECRET = 'test-only-app-secret-of-32-characters-or-more'
await startTestServer()

const db = createDb(process.env.DATABASE_URL!)
const run = crypto.randomUUID().slice(0, 8)
const account = (name: string) => ({
  email: `matrix.${name}.${run}@example.com`,
  username: `matrix_${name}_${run}`,
  password: `a long passphrase ${run}`,
})
const cookies = { member: '', unverified: '', staff: '', staffMfa: '', suspended: '' }

// A valid body where the validation would answer 400 before the use case declares its policy
const BODIES: Record<string, unknown> = {
  'POST /api/admin/game-versions': { slug: 'matrix', nameEn: 'Matrix', nameFr: 'Matrice', position: 900 },
  'POST /api/admin/zones/merge': { zoneCustom: 'Somewhere', targetSlug: 'elwynn-forest' },
  'POST /api/admin/zones': { slug: 'somewhere', nameEn: 'Somewhere', nameFr: 'Quelque part' },
  'POST /api/auth/mfa/verify': { code: '000000' },
  'POST /api/auth/mfa/challenge': { code: '000000' },
  'PATCH /api/admin/users/[id]/role': { role: 'user' },
  'PATCH /api/admin/settings': { key: 'moderation.reportsToHide', value: 3 },
  'POST /api/admin/invites': { email: 'matrix@example.com' },
  'POST /api/admin/photos/[id]/quest-highlight': { highlight: 'Sample' },
  'POST /api/admin/moderation/sanctions': {
    type: 'warning',
    userId: crypto.randomUUID(),
    reason: 'Insults in the comments.',
    rule: 'hate',
  },
  'POST /api/admin/moderation/ban': {
    userId: crypto.randomUUID(),
    reason: 'Repeated hate after a suspension.',
    rule: 'hate',
  },
  'POST /api/admin/moderation/ban/lift': { userId: crypto.randomUUID(), reason: 'Lifted after an appeal.' },
  'POST /api/admin/moderation/sanctions/lift': { userId: crypto.randomUUID(), reason: 'Lifted after a talk.' },
  'POST /api/admin/moderation/remove-link': {
    userId: crypto.randomUUID(),
    platform: 'twitch',
    reason: 'Links to an insulting channel.',
    rule: 'hate',
  },
  'POST /api/admin/moderation/undo': {
    photoId: crypto.randomUUID(),
    reason: 'Appeal accepted by email.',
    rule: 'other',
  },
  'POST /api/admin/legal': {
    version: 'matrix-1',
    summaryEn: 'Matrix summary',
    summaryFr: 'Resume matrice',
    effectiveAt: '2030-01-01T00:00:00.000Z',
  },
  'POST /api/admin/contests': {
    slug: 'matrix',
    titleEn: 'Matrix',
    titleFr: 'Matrice',
    descriptionEn: 'A contest for the matrix.',
    descriptionFr: 'Un concours pour la matrice.',
    theme: 'Matrix',
    startsAt: '2030-01-01T00:00:00.000Z',
    endsAt: '2030-02-01T00:00:00.000Z',
  },
  'PATCH /api/admin/contests/[id]': { titleEn: 'Matrix' },
  'POST /api/admin/contests/[id]/cancel': { reason: 'Cancelled by the matrix test.' },
  'POST /api/admin/contests/[id]/entries/[entryId]/disqualify': { reason: 'Disqualified by the matrix test.' },
  'POST /api/admin/secrets': { slug: 'matrix', titleEn: 'Matrix', titleFr: 'Matrice' },
  'POST /api/admin/secrets/[id]/steps': {
    stepOrder: 1,
    answer: 'matrix',
    clueEn: 'A clue for the matrix.',
    clueFr: 'Un indice pour la matrice.',
  },
  'POST /api/admin/secrets/[id]/status': { status: 'active' },
  'POST /api/admin/secrets/[id]/texts': { introEn: null, introFr: null, objectNameEn: null, objectNameFr: null },
  'POST /api/admin/appeals/[id]/resolve': { outcome: 'upheld', reason: 'Upheld by the matrix test.' },
  'POST /api/admin/moderation/decisions': {
    targetType: 'profile',
    targetId: crypto.randomUUID(),
    decision: 'dismissed',
    reason: 'Nothing against the rules.',
    rule: 'other',
  },
}
const PARAMS: Record<string, string> = {
  id: '0'.repeat(64),
  provider: 'google',
  name: 'Ash',
  username: 'Ash',
  slug: 'matrix',
}
const QUERIES: Record<string, string> = { 'GET /api/admin/users': '?q=Ash' }
// The admin routes read a UUID, the others a 64-character hex id
const ADMIN_ID = crypto.randomUUID()
const ENTRY_ID = crypto.randomUUID()
// The sign-out ends the member's session: last
const routes = Object.entries(ROUTES).sort(([a], [b]) => Number(a.endsWith('signout')) - Number(b.endsWith('signout')))

// A suspended member is refused by the use case, past the validation: valid bodies and a UUID id (T-57f)
const UUID = crypto.randomUUID()
const SUSPENDED_BODIES: Record<string, unknown> = {
  'POST /api/me/avatar-upload-url': { contentType: 'image/png', bytes: 100_000, width: 512, height: 512 },
  'POST /api/me/avatar/complete': { version: UUID },
  'POST /api/photos/upload-url': { contentType: 'image/png', bytes: 1_000_000, width: 1920, height: 1080 },
  'POST /api/photos/[id]/complete': { title: 'Matrix', gameVersion: 'retail' },
  'PATCH /api/photos/[id]': { title: 'Matrix' },
  'POST /api/photos/[id]/comments': { body: 'Nice light.' },
  'PATCH /api/comments/[id]': { body: 'Nice light.' },
  'POST /api/reports': { targetType: 'photo', targetId: UUID, reason: 'spam' },
}

function call(route: string, as: 'visitor' | keyof typeof cookies, override: { id?: string; body?: unknown } = {}) {
  const [method, path] = route.split(' ') as [string, string]
  const param = (key: string) =>
    key === 'id'
      ? (override.id ?? (path.startsWith('/api/admin/') ? ADMIN_ID : PARAMS.id!))
      : key === 'entryId'
        ? ENTRY_ID
        : PARAMS[key]!
  const url = path.replace(/\[(\w+)\]/g, (_, key: string) => param(key)) + (QUERIES[route] ?? '')
  return fetch(url, {
    method,
    redirect: 'manual',
    headers: {
      'sec-fetch-site': 'same-origin',
      'cf-connecting-ip': crypto.randomUUID(),
      ...(method === 'GET' ? {} : { 'content-type': 'application/json' }),
      ...(as === 'visitor' ? {} : { cookie: cookies[as] }),
    },
    ...(method === 'GET' ? {} : { body: JSON.stringify(override.body ?? BODIES[route] ?? {}) }),
  })
}

beforeAll(async () => {
  const post = (path: string, body: unknown) =>
    fetch(path, {
      method: 'POST',
      headers: {
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        'cf-connecting-ip': crypto.randomUUID(),
      },
      body: JSON.stringify(body),
    })
  for (const as of ['member', 'unverified', 'staff', 'staffMfa', 'suspended'] as const) {
    const { email, password, username } = account(
      as === 'suspended' ? 'susp' : as === 'unverified' ? 'unver' : as === 'staffMfa' ? 'smfa' : as,
    ) // usernames: 24 at most
    const token = crypto.randomUUID()
    const tokenHash = createHash('sha256').update(token).digest('hex')
    await db
      .insert(betaInvites)
      .values({ emailHmac: 'matrix-test', tokenHash, expiresAt: new Date(Date.now() + 3600_000) })
    await post('/api/auth/signup', {
      email,
      password,
      username,
      termsAccepted: true,
      turnstileToken: TURNSTILE_DUMMY_TOKEN,
      inviteToken: token,
    })
    if (as !== 'unverified') await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.email, email))
    if (as === 'staff' || as === 'staffMfa')
      await db.update(users).set({ role: 'moderator' }).where(eq(users.email, email))
    const signedIn = await post('/api/auth/signin', { email, password })
    cookies[as] = (signedIn.headers.get('set-cookie') ?? '').split(';')[0]!
    expect(cookies[as]).toMatch(/=/)
    if (as === 'staffMfa') {
      const setup = (await (
        await fetch('/api/auth/mfa/setup', {
          method: 'POST',
          headers: { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', cookie: cookies[as] },
          body: '{}',
        })
      ).json()) as { secret: string }
      const verified = await fetch('/api/auth/mfa/verify', {
        method: 'POST',
        headers: { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', cookie: cookies[as] },
        body: JSON.stringify({ code: await totpAt(setup.secret, Math.floor(Date.now() / 30_000) - 1) }),
      })
      cookies[as] = (verified.headers.get('set-cookie') ?? '').split(';')[0]!
    }
    // Suspended once signed in: the session reads the status at each request (US-53.2)
    if (as === 'suspended')
      await db
        .update(users)
        .set({ status: 'suspended', suspendedUntil: new Date(Date.now() + 86_400_000) })
        .where(eq(users.email, email))
  }
})

afterAll(async () => {
  await db.delete(users).where(like(users.email, 'matrix.%@example.com'))
  await db.delete(betaInvites).where(eq(betaInvites.emailHmac, 'matrix-test'))
  await db.$client.end()
})

describe('authorization matrix', () => {
  it.each(routes)('US-55 %s as a visitor: 401 for a member route, open otherwise', async (route, { access }) => {
    const response = await call(route, 'visitor')
    if (access !== 'public') expect((await response.json()).error.code).toBe('UNAUTHENTICATED')
    else expect(response.status).not.toBe(401)
  })

  it.each(routes)('US-55 %s as a member: neither 401 nor 403, but 403 for a staff route', async (route, { access }) => {
    const response = await call(route, 'member')
    if (['staff', 'staff_mfa', 'admin'].includes(access))
      expect((await response.json()).error.details).toMatchObject({ reason: 'role' })
    else if (access === 'member_reauth')
      expect((await response.json()).error.details).toMatchObject({ reason: 'reauth_required' })
    else expect([401, 403]).not.toContain(response.status)
  })

  // Column « Suspendu » of annexe B (T-57f): refused where it posts, likes, comments or reports; open elsewhere
  const sanctioned = routes.filter(([, { sanctioned }]) => sanctioned)
  it.each(sanctioned)('US-53.2 %s as a suspended member: 403 suspended', async (route) => {
    const response = await call(route, 'suspended', { id: crypto.randomUUID(), body: SUSPENDED_BODIES[route] })
    expect((await response.json()).error.details).toMatchObject({ reason: 'suspended' })
  })

  const openToSuspended = routes.filter(
    ([, { access, sanctioned }]) => ['member', 'member_reauth'].includes(access) && !sanctioned,
  )
  it.each(openToSuspended)('US-53.2 %s as a suspended member: not refused for the suspension', async (route) => {
    const body = await (await call(route, 'suspended')).json().catch(() => null)
    expect(body?.error?.details?.reason).not.toBe('suspended')
  })

  const staffRoutes = routes.filter(([, { access }]) => access === 'staff')
  it.each(staffRoutes)('US-55.2 %s as a moderator before the TOTP: neither 401 nor 403', async (route) => {
    expect([401, 403]).not.toContain((await call(route, 'staff')).status)
  })

  // After the TOTP and as admin: tests/api/admin-roles.test.ts
  const adminRoutes = routes.filter(([, { access }]) => ['staff_mfa', 'admin'].includes(access))
  it.each(adminRoutes)('US-55.2 %s as a moderator before the TOTP: 403', async (route, { access }) => {
    const reason = access === 'admin' ? 'role' : 'mfa_required'
    expect((await (await call(route, 'staff')).json()).error.details).toMatchObject({ reason })
  })

  const adminOnlyRoutes = routes.filter(([, { access }]) => access === 'admin')
  it.each(adminOnlyRoutes)('US-55 %s as a moderator after the TOTP: 403 role', async (route) => {
    expect((await (await call(route, 'staffMfa')).json()).error.details).toMatchObject({ reason: 'role' })
  })

  const verifiedRoutes = [
    'POST /api/reports',
    'POST /api/photos/upload-url',
    'POST /api/photos/[id]/complete',
    'POST /api/photos/[id]/comments',
    'POST /api/me/avatar-upload-url',
    'POST /api/me/avatar/complete',
  ]
  // Valid bodies, as for the suspended member: the validation answers 400 before the use case's policy
  it.each(verifiedRoutes)('US-08.1 %s as an unverified member: 403 email_unverified', async (route) => {
    const response = await call(route, 'unverified', { id: crypto.randomUUID(), body: SUSPENDED_BODIES[route] })
    expect((await response.json()).error.details).toMatchObject({ reason: 'email_unverified' })
  })
})
