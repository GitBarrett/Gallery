import { fetch } from '@nuxt/test-utils/e2e'
import { startTestServer } from './server'
import { eq, like } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { phc } from '../../scripts/seed.mjs'
import { createDb } from '../../server/db/client'
import { gameVersions, photos, userSocialLinks, users } from '../../server/db/schema'
import { ErrorResponse } from '../../shared/contracts/errors'

process.env.NUXT_PUBLIC_SITE_URL = 'http://localhost:3000'
process.env.NUXT_FAKE_PROVIDERS = 'true'
process.env.NUXT_APP_SECRET = 'test-only-app-secret-of-32-characters-or-more'
await startTestServer()

const db = createDb(process.env.DATABASE_URL!)

afterAll(async () => {
  await db.delete(users).where(like(users.username, 'Prof_%'))
  await db.$client.end()
})

async function member(status = 'active', createdAt = new Date('2026-11-01T10:00:00Z')) {
  const username = `Prof_${crypto.randomUUID().slice(0, 8)}`
  const [user] = await db
    .insert(users)
    .values({ username, status, bio: 'Moonwell watcher.', createdAt })
    .returning({ id: users.id })
  await db.insert(userSocialLinks).values([
    { userId: user!.id, platform: 'discord', handle: 'moonwell' },
    { userId: user!.id, platform: 'twitch', handle: 'Moonwell_tv' },
  ])
  return username
}

describe('GET /api/users/{username}', () => {
  it('US-05.3 gives the public profile in any case, with the display case and no private field', async () => {
    const username = await member()
    const response = await fetch(`/api/users/${username.toLowerCase()}`)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      id: expect.any(String),
      username,
      avatarUrl: null,
      bio: 'Moonwell watcher.',
      memberSince: '2026-11-01T10:00:00.000Z',
      coverPhotoId: null,
      stats: { captures: 0, likes: 0, legendary: 0 },
      socialLinks: [
        { platform: 'twitch', label: 'Moonwell_tv', url: 'https://twitch.tv/Moonwell_tv' },
        { platform: 'discord', label: 'moonwell', url: null },
      ],
    })
  })

  it('US-82.5 hides the social links of a suspended account or one created less than 7 days ago', async () => {
    for (const username of [await member('suspended'), await member('active', new Date())]) {
      const response = await fetch(`/api/users/${username}`)
      expect((await response.json()).socialLinks, username).toEqual([])
    }
  })

  it('US-05.3 answers 404 for an unknown, banned or deleted account', async () => {
    for (const username of ['Prof_nobody', await member('banned'), await member('pending_deletion')]) {
      const response = await fetch(`/api/users/${username}`)
      expect(response.status, username).toBe(404)
      expect(ErrorResponse.parse(await response.json()).error.code).toBe('NOT_FOUND')
    }
  })
})

describe('PATCH /api/me coverPhotoId (T-57z)', () => {
  it('US-05.5 sets one of my public captures as banner, refuses another one, drops one no longer public', async () => {
    const run = crypto.randomUUID().slice(0, 8)
    const password = 'a long passphrase'
    const [ash, brook] = await db
      .insert(users)
      .values([
        { email: `prof.ash.${run}@example.com`, username: `Prof_a${run}`, passwordHash: phc(password) },
        { username: `Prof_b${run}` },
      ])
      .returning()
    const [version] = await db.select().from(gameVersions).where(eq(gameVersions.slug, 'wow-forever'))
    const capture = { mime: 'image/png', bytes: 1, width: 1920, height: 1080, title: 'Cover', status: 'published' }
    const done = { gameVersionId: version!.id, uploadedAt: new Date(), publishedAt: new Date() }
    const [mine, theirs] = [crypto.randomUUID(), crypto.randomUUID()]
    await db.insert(photos).values([
      { ...capture, ...done, id: mine, userId: ash!.id },
      { ...capture, ...done, id: theirs, userId: brook!.id },
    ])
    const headers = { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', 'cf-connecting-ip': run }
    const signedIn = await fetch('/api/auth/signin', {
      method: 'POST',
      headers,
      body: JSON.stringify({ email: `prof.ash.${run}@example.com`, password }),
    })
    const cookie = (signedIn.headers.get('set-cookie') ?? '').split(';')[0]!
    const patch = (coverPhotoId: string | null) =>
      fetch('/api/me', { method: 'PATCH', headers: { ...headers, cookie }, body: JSON.stringify({ coverPhotoId }) })
    const cover = async () => (await (await fetch(`/api/users/${ash!.username}`)).json()).coverPhotoId

    expect((await patch(theirs)).status).toBe(400)
    expect((await patch(mine)).status).toBe(200)
    expect(await cover()).toBe(mine)
    await db.update(photos).set({ status: 'hidden' }).where(eq(photos.id, mine))
    expect(await cover()).toBeNull() // hidden: the default banner, the choice kept
    await db.delete(photos).where(eq(photos.id, mine))
    const [after] = await db.select({ cover: users.coverPhotoId }).from(users).where(eq(users.id, ash!.id))
    expect(after?.cover).toBeNull() // deleted: the choice goes with it
    expect((await patch(null)).status).toBe(200)
  })
})
