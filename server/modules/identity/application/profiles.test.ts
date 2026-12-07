import { describe, expect, it } from 'vitest'
import { inMemoryIdentityRepository } from '../../../../tests/fakes/in-memory-identity-repository'
import { fixedClock } from '../../../../tests/fakes/fixed-clock'
import { getProfile, updateProfile } from './profiles'

async function setup(status = 'active', createdAt = new Date('2026-11-01T10:00:00Z')) {
  const fake = inMemoryIdentityRepository()
  await fake.repo.createUser({
    id: 'ash',
    email: 'ash@example.com',
    username: 'Ash_Barrett',
    passwordHash: 'h',
    locale: 'en',
    termsAcceptedAt: new Date('2026-11-01T00:00:00Z'),
    termsVersion: 'v',
  })
  Object.assign(fake.users[0]!, { status, bio: 'Night elf hunter.', createdAt })
  await fake.repo.setSocialLinks('ash', [
    { platform: 'twitch', handle: 'Ash_Barrett' },
    { platform: 'discord', handle: 'ash.barrett' },
    { platform: 'website', handle: 'https://ash.example.com/shots' },
    { platform: 'x', handle: 'not a valid handle' }, // stored before a rule change: no link
  ])
  return getProfile({ repo: fake.repo, clock: fixedClock('2026-11-23T12:00:00Z') })
}

describe('getProfile', () => {
  it('US-05.3 gives the public profile of a username in any case, in its display case', async () => {
    const run = await setup()
    expect(await run({ username: 'ash_barrett' })).toEqual({
      ok: true,
      value: expect.objectContaining({
        username: 'Ash_Barrett',
        bio: 'Night elf hunter.',
        memberSince: new Date('2026-11-01T10:00:00Z'),
      }),
    })
  })

  it('US-82.4 gives the social links built by the server from the fixed templates, Discord without a link', async () => {
    const result = await (await setup())({ username: 'Ash_Barrett' })
    expect(result.ok && result.value.socialLinks).toEqual([
      { platform: 'twitch', label: 'Ash_Barrett', url: 'https://twitch.tv/Ash_Barrett' },
      { platform: 'discord', label: 'ash.barrett', url: null },
      { platform: 'website', label: 'ash.example.com', url: 'https://ash.example.com/shots' },
    ])
  })

  it('US-82.5 hides the social links of a suspended account or one created less than 7 days ago', async () => {
    const links = async (status: string, createdAt: string) => {
      const result = await (await setup(status, new Date(createdAt)))({ username: 'Ash_Barrett' })
      return result.ok ? result.value.socialLinks.length : null
    }
    expect(await links('suspended', '2026-11-01T10:00:00Z')).toBe(0)
    expect(await links('active', '2026-11-16T12:00:01Z')).toBe(0) // 1 s short of 7 days
    expect(await links('active', '2026-11-16T12:00:00Z')).toBe(3)
  })

  it('US-05.3 shows a suspended member, not a banned one nor one being deleted', async () => {
    expect((await (await setup('suspended'))({ username: 'Ash_Barrett' })).ok).toBe(true)
    for (const status of ['banned', 'pending_deletion'])
      expect(await (await setup(status))({ username: 'Ash_Barrett' })).toEqual({
        ok: false,
        error: { kind: 'not_found' },
      })
  })

  it('answers not found for an unknown username', async () => {
    expect(await (await setup())({ username: 'nobody' })).toEqual({ ok: false, error: { kind: 'not_found' } })
  })
})

describe('updateProfile', () => {
  const actor = { id: 'ash', status: 'active' }
  async function fresh() {
    const fake = inMemoryIdentityRepository()
    await fake.repo.createUser({
      id: 'ash',
      email: 'ash@example.com',
      username: 'Ash_Barrett',
      passwordHash: 'h',
      locale: 'en',
      termsAcceptedAt: new Date('2026-11-01T00:00:00Z'),
      termsVersion: 'v',
    })
    return { fake, run: updateProfile({ repo: fake.repo, clock: fixedClock('2026-12-05T08:00:00Z') }) }
  }

  it('US-07.1 saves the trimmed bio and the language of the member', async () => {
    const { fake, run } = await fresh()
    expect(await run({ actor, bio: '  Night elf hunter. ', locale: 'fr' })).toEqual({ ok: true, value: undefined })
    expect(fake.users[0]).toMatchObject({ bio: 'Night elf hunter.', locale: 'fr' })
    await run({ actor, bio: '' })
    expect(fake.users[0]).toMatchObject({ bio: null, locale: 'fr' })
  })

  it('US-07.1 refuses a bio over 300 characters or with an insult, and saves nothing', async () => {
    const { fake, run } = await fresh()
    expect(await run({ actor, bio: 'b'.repeat(301), locale: 'fr' })).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'bio', reason: 'too_long' },
    })
    expect(await run({ actor, bio: 'the bastard' })).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'bio', reason: 'insult' },
    })
    expect(fake.users[0]).toMatchObject({ locale: 'en' })
  })

  it('US-07.5 saves the given notification preferences, a suspended member too', async () => {
    const { fake, run } = await fresh()
    expect((await run({ actor: { id: 'ash', status: 'suspended' }, notificationPrefs: { likes: false } })).ok).toBe(
      true,
    )
    expect((await fake.repo.findRecipient('ash'))?.notificationPrefs).toEqual({
      likes: false,
      comments: true,
      followers: true,
      contests: true,
      weeklyDigest: true,
    })
  })

  it('T-57p saves the faction, a suspended member too', async () => {
    const { fake, run } = await fresh()
    expect((await run({ actor: { id: 'ash', status: 'suspended' }, faction: 'horde' })).ok).toBe(true)
    expect((await fake.repo.findRecipient('ash'))?.faction).toBe('horde')
  })

  it('US-07.1 lets a suspended member change their language, not their bio', async () => {
    const { fake, run } = await fresh()
    const suspended = { id: 'ash', status: 'suspended' }
    expect(await run({ actor: suspended, bio: 'Hello' })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'suspended' },
    })
    expect((await run({ actor: suspended, locale: 'fr' })).ok).toBe(true)
    expect(fake.users[0]).toMatchObject({ locale: 'fr' })
    expect(fake.users[0]?.bio).toBeUndefined()
  })
})

describe('profile cover (T-57z)', () => {
  const COVER = '0193a000-0000-7000-8000-0000000000c1'
  async function fresh() {
    const fake = inMemoryIdentityRepository()
    for (const [id, username] of [
      ['ash', 'Ash_Barrett'],
      ['brook', 'Brook'],
    ])
      await fake.repo.createUser({
        id: id!,
        email: `${id}@example.com`,
        username: username!,
        passwordHash: 'h',
        locale: 'en',
        termsAcceptedAt: new Date('2026-11-01T00:00:00Z'),
        termsVersion: 'v',
      })
    fake.publicPhotos.push({ id: COVER, userId: 'ash' })
    const clock = fixedClock('2026-12-05T08:00:00Z')
    return { fake, set: updateProfile({ repo: fake.repo, clock }), view: getProfile({ repo: fake.repo, clock }) }
  }
  const coverOf = async (view: Awaited<ReturnType<typeof fresh>>['view'], username = 'Ash_Barrett') => {
    const result = await view({ username })
    return result.ok ? result.value.coverPhotoId : undefined
  }

  it('US-05.5 sets one of my public captures as the banner of my profile, then removes it', async () => {
    const { set, view } = await fresh()
    expect(await coverOf(view)).toBeNull()
    expect(await set({ actor: { id: 'ash', status: 'active' }, coverPhotoId: COVER })).toEqual({
      ok: true,
      value: undefined,
    })
    expect(await coverOf(view)).toBe(COVER)
    expect((await set({ actor: { id: 'ash', status: 'suspended' }, coverPhotoId: null })).ok).toBe(true)
    expect(await coverOf(view)).toBeNull()
  })

  it('US-05.5 refuses a capture of another member or one not public, and keeps the banner', async () => {
    const { fake, set, view } = await fresh()
    await set({ actor: { id: 'ash', status: 'active' }, coverPhotoId: COVER })
    const refused = { ok: false, error: { kind: 'invalid', field: 'coverPhotoId', reason: 'unknown' } }
    expect(await set({ actor: { id: 'brook', status: 'active' }, coverPhotoId: COVER })).toEqual(refused)
    expect(await set({ actor: { id: 'ash', status: 'active' }, coverPhotoId: crypto.randomUUID() })).toEqual(refused)
    expect(await coverOf(view)).toBe(COVER)
    fake.publicPhotos.length = 0 // hidden, unpublished or deleted: the default banner is back
    expect(await coverOf(view)).toBeNull()
  })
})
