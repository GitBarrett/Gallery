import { describe, expect, it, vi } from 'vitest'
import type { Actor } from '../../identity'
import {
  addPhotoToCollection,
  createCollection,
  deleteCollection,
  getCollection,
  listMyCollections,
  listUserCollections,
  removePhotoFromCollection,
  updateCollection,
} from './collections'
import type { CollectionsRepository, StoredCollection } from './ports'

const thresholds = { uncommon: 10, rare: 25, epic: 60, legendary: 150 }
const actor: Actor = {
  id: 'user-1',
  username: 'Kaelys',
  role: 'user',
  status: 'active',
  emailVerified: true,
  mfaVerified: false,
  avatar: null,
  reauthAt: null,
}
const unverified: Actor = { ...actor, emailVerified: false }
const suspended: Actor = { ...actor, status: 'suspended' }
const stranger: Actor = { ...actor, id: 'user-2', username: 'Ash' }

const collection: StoredCollection = {
  id: 'col-1',
  userId: 'user-1',
  ownerUsername: 'Kaelys',
  name: 'Azeroth Sunsets',
  description: null,
  isPublic: false,
  createdAt: new Date('2026-12-01T10:00:00.000Z'),
}

function repo(overrides: Partial<CollectionsRepository> = {}): CollectionsRepository {
  return {
    countByUser: async () => 0,
    listByUser: async () => [],
    findOwnerByUsername: async () => ({ id: 'user-1', username: 'Kaelys' }),
    create: async (input) => ({ ...collection, ...input, id: 'col-new' }),
    findById: async (id) => (id === collection.id ? collection : null),
    update: async () => collection,
    delete: async () => true,
    countPhotos: async () => 0,
    isPublicPhoto: async () => true,
    addPhoto: async () => {},
    removePhoto: async () => true,
    listPhotos: async () => [],
    ...overrides,
  }
}

describe('collections rules (US-34)', () => {
  it('US-34.2 lists the caller own collections, and only public ones of another member', async () => {
    const listByUser = vi.fn(async () => [])
    await listMyCollections({ repo: repo({ listByUser }) })({ actorId: 'user-1' })
    expect(listByUser).toHaveBeenLastCalledWith('user-1', false)

    const own = await listUserCollections({ repo: repo({ listByUser }) })({ username: 'Kaelys', viewerId: 'user-1' })
    expect(own).toEqual({ ok: true, value: [] })
    expect(listByUser).toHaveBeenLastCalledWith('user-1', false)

    await listUserCollections({ repo: repo({ listByUser }) })({ username: 'Kaelys', viewerId: 'user-2' })
    expect(listByUser).toHaveBeenLastCalledWith('user-1', true)
  })

  it('US-34.2 answers not_found for an unknown member', async () => {
    const res = await listUserCollections({ repo: repo({ findOwnerByUsername: async () => null }) })({
      username: 'nobody',
      viewerId: null,
    })
    expect(res).toEqual({ ok: false, error: { kind: 'not_found' } })
  })

  it('US-34.1 creates a collection with defaults, and refuses unverified and suspended members', async () => {
    const created = await createCollection({ repo: repo() })({ actor, name: 'Sunsets' })
    expect(created).toEqual({
      ok: true,
      value: {
        id: 'col-new',
        name: 'Sunsets',
        description: null,
        isPublic: false,
        photoCount: 0,
        coverPhotoId: null,
        createdAt: collection.createdAt,
      },
    })
    expect((await createCollection({ repo: repo() })({ actor: unverified, name: 'x' })).ok).toBe(false)
    expect(await createCollection({ repo: repo() })({ actor: suspended, name: 'x' })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'suspended' },
    })
  })

  it('US-34.2 reads a public collection to anyone, and a private one to its owner only', async () => {
    const pub = repo({ findById: async () => ({ ...collection, isPublic: true }) })
    expect(
      (await getCollection({ repo: pub, thresholds: async () => thresholds })({ id: 'col-1', viewerId: null })).ok,
    ).toBe(true)
    const own = await getCollection({ repo: repo(), thresholds: async () => thresholds })({
      id: 'col-1',
      viewerId: 'user-1',
    })
    expect(own.ok).toBe(true)
    expect(
      await getCollection({ repo: repo(), thresholds: async () => thresholds })({ id: 'missing', viewerId: null }),
    ).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
  })

  it('US-34.2 refuses a malformed cursor', async () => {
    const res = await getCollection({ repo: repo(), thresholds: async () => thresholds })({
      id: 'col-1',
      viewerId: 'user-1',
      cursor: 'not-a-date',
    })
    expect(res).toEqual({ ok: false, error: { kind: 'invalid', field: 'cursor', reason: 'unknown' } })
  })

  it('US-34.2 pages photos: a next cursor appears only when one more row exists', async () => {
    const row = (i: number) => ({
      id: `p-${i}`,
      title: `Capture ${i}`,
      likes: 3,
      addedAt: new Date(Date.UTC(2026, 11, 1, 0, i)),
    })
    const rows = [row(1), row(2), row(3)]
    const paged = await getCollection({
      repo: repo({ listPhotos: async () => rows as never }),
      thresholds: async () => thresholds,
    })({ id: 'col-1', viewerId: 'user-1', limit: 2 })
    expect(paged.ok && paged.value.items.map((i) => i.id)).toEqual(['p-1', 'p-2'])
    expect(paged.ok && paged.value.nextCursor).toBe(row(2).addedAt.toISOString())

    const lastPage = await getCollection({
      repo: repo({ listPhotos: async () => [row(1)] as never }),
      thresholds: async () => thresholds,
    })({ id: 'col-1', viewerId: 'user-1', cursor: '2026-12-01T00:00:00.000Z', limit: 2 })
    expect(lastPage.ok && lastPage.value.nextCursor).toBeNull()
  })

  it('US-34.1 updates the caller collection only, and refuses others and unverified members', async () => {
    const updated = await updateCollection({ repo: repo() })({ actor, id: 'col-1', name: 'Dawns' })
    expect(updated.ok).toBe(true)
    expect(await updateCollection({ repo: repo() })({ actor: stranger, id: 'col-1', name: 'x' })).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
    expect((await updateCollection({ repo: repo() })({ actor: unverified, id: 'col-1', name: 'x' })).ok).toBe(false)
    expect(
      await updateCollection({ repo: repo({ update: async () => null }) })({ actor, id: 'col-1', name: 'x' }),
    ).toEqual({ ok: false, error: { kind: 'not_found' } })
  })

  it('US-34.1 deletes the caller collection only, and refuses others and suspended members', async () => {
    const del = vi.fn(async () => true)
    expect((await deleteCollection({ repo: repo({ delete: del }) })({ actor, id: 'col-1' })).ok).toBe(true)
    expect(del).toHaveBeenCalledWith('col-1')
    expect(await deleteCollection({ repo: repo() })({ actor: stranger, id: 'col-1' })).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
    expect((await deleteCollection({ repo: repo() })({ actor: suspended, id: 'col-1' })).ok).toBe(false)
  })

  it('US-34.1 adds only public captures to the caller collection', async () => {
    const addPhoto = vi.fn(async () => {})
    expect(
      (await addPhotoToCollection({ repo: repo({ addPhoto }) })({ actor, collectionId: 'col-1', photoId: 'p-1' })).ok,
    ).toBe(true)
    expect(addPhoto).toHaveBeenCalledWith('col-1', 'p-1')
    expect(
      await addPhotoToCollection({ repo: repo({ isPublicPhoto: async () => false }) })({
        actor,
        collectionId: 'col-1',
        photoId: 'p-1',
      }),
    ).toEqual({ ok: false, error: { kind: 'not_found' } })
    expect(
      await addPhotoToCollection({ repo: repo() })({ actor: stranger, collectionId: 'col-1', photoId: 'p-1' }),
    ).toEqual({ ok: false, error: { kind: 'not_found' } })
    expect(
      (await addPhotoToCollection({ repo: repo() })({ actor: unverified, collectionId: 'col-1', photoId: 'p-1' })).ok,
    ).toBe(false)
    expect(
      (await addPhotoToCollection({ repo: repo() })({ actor: suspended, collectionId: 'col-1', photoId: 'p-1' })).ok,
    ).toBe(false)
  })

  it('US-34.1 removes a capture from the caller collection, and refuses others', async () => {
    const removePhoto = vi.fn(async () => true)
    expect(
      (
        await removePhotoFromCollection({ repo: repo({ removePhoto }) })({
          actor,
          collectionId: 'col-1',
          photoId: 'p-1',
        })
      ).ok,
    ).toBe(true)
    expect(removePhoto).toHaveBeenCalledWith('col-1', 'p-1')
    expect(
      await removePhotoFromCollection({ repo: repo() })({ actor: stranger, collectionId: 'col-1', photoId: 'p-1' }),
    ).toEqual({ ok: false, error: { kind: 'not_found' } })
    expect(
      (await removePhotoFromCollection({ repo: repo() })({ actor: unverified, collectionId: 'col-1', photoId: 'p-1' }))
        .ok,
    ).toBe(false)
    expect(
      (await removePhotoFromCollection({ repo: repo() })({ actor: suspended, collectionId: 'col-1', photoId: 'p-1' }))
        .ok,
    ).toBe(false)
  })
})
