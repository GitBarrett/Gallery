import { describe, expect, it } from 'vitest'
import type { QualityThresholds } from '../../../../shared/domain/quality'
import type { Actor } from '../../identity'
import {
  addPhotoToCollection,
  createCollection,
  getCollection,
  MAX_COLLECTIONS_PER_USER,
  MAX_PHOTOS_PER_COLLECTION,
} from './collections'
import type { CollectionsRepository, StoredCollection } from './ports'

const thresholds: QualityThresholds = { uncommon: 10, rare: 25, epic: 60, legendary: 150 }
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

function fakeRepo(overrides: Partial<CollectionsRepository> = {}): CollectionsRepository {
  const collection: StoredCollection = {
    id: 'col-1',
    userId: 'user-1',
    ownerUsername: 'Kaelys',
    name: 'Azeroth Sunsets',
    description: null,
    isPublic: false,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
  }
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

describe('collections', () => {
  it('US-34.1 enforces maximum 50 collections per member', async () => {
    const useCase = createCollection({ repo: fakeRepo({ countByUser: async () => MAX_COLLECTIONS_PER_USER }) })
    const res = await useCase({ actor, name: 'Too many' })
    expect(res).toEqual({ ok: false, error: { kind: 'invalid', field: 'collections', reason: 'limit_reached' } })
  })

  it('US-34.1 enforces maximum 500 captures per collection', async () => {
    const useCase = addPhotoToCollection({ repo: fakeRepo({ countPhotos: async () => MAX_PHOTOS_PER_COLLECTION }) })
    const res = await useCase({ actor, collectionId: 'col-1', photoId: 'p-1' })
    expect(res).toEqual({ ok: false, error: { kind: 'invalid', field: 'photos', reason: 'limit_reached' } })
  })

  it('US-34.2 returns 404 when a visitor or another member opens a private collection', async () => {
    const useCase = getCollection({ repo: fakeRepo(), thresholds: async () => thresholds })
    expect(await useCase({ id: 'col-1', viewerId: null })).toEqual({ ok: false, error: { kind: 'not_found' } })
    expect(await useCase({ id: 'col-1', viewerId: 'other-user' })).toEqual({ ok: false, error: { kind: 'not_found' } })
    const ownerRes = await useCase({ id: 'col-1', viewerId: 'user-1' })
    expect(ownerRes.ok).toBe(true)
  })
})
