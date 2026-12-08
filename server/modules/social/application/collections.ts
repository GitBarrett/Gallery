import { qualityFromLikes, type QualityThresholds } from '../../../../shared/domain/quality'
import { err, ok, type Result } from '../../../../shared/domain/result'
import { notSanctioned, requireVerified, type Actor } from '../../identity'
import type { SocialError } from './likes'
import type { CollectionPhotoRow, CollectionsRepository, CollectionSummaryRow } from './ports'

export const MAX_COLLECTIONS_PER_USER = 50
export const MAX_PHOTOS_PER_COLLECTION = 500
const COLLECTION_PAGE = 30

type Deps = { repo: CollectionsRepository }
type DetailDeps = { repo: CollectionsRepository; thresholds: () => Promise<QualityThresholds> }

export const listMyCollections =
  (deps: Deps) =>
  async (query: { actorId: string }): Promise<CollectionSummaryRow[]> =>
    deps.repo.listByUser(query.actorId, false)

export const listUserCollections =
  (deps: Deps) =>
  async (query: {
    username: string
    viewerId: string | null
  }): Promise<Result<CollectionSummaryRow[], SocialError>> => {
    const owner = await deps.repo.findOwnerByUsername(query.username)
    if (!owner) return err({ kind: 'not_found' })
    const publicOnly = owner.id !== query.viewerId
    return ok(await deps.repo.listByUser(owner.id, publicOnly))
  }

/** Creates a collection (US-34.1): max 50 collections per member. */
export const createCollection =
  (deps: Deps) =>
  async (cmd: {
    actor: Actor
    name: string
    description?: string | null
    isPublic?: boolean
  }): Promise<Result<CollectionSummaryRow, SocialError>> => {
    const verified = requireVerified(cmd.actor)
    if (!verified.ok) return verified
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active
    const existing = await deps.repo.countByUser(cmd.actor.id)
    if (existing >= MAX_COLLECTIONS_PER_USER) {
      return err({ kind: 'invalid', field: 'collections', reason: 'limit_reached' })
    }
    const created = await deps.repo.create({
      userId: cmd.actor.id,
      name: cmd.name,
      description: cmd.description ?? null,
      isPublic: cmd.isPublic ?? false,
    })
    return ok({
      id: created.id,
      name: created.name,
      description: created.description,
      isPublic: created.isPublic,
      photoCount: 0,
      coverPhotoId: null,
      createdAt: created.createdAt,
    })
  }

/** Reads a collection and its public, non-deleted captures (US-34.2: private -> 404 for others; US-34.3: deleted absent). */
export const getCollection =
  (deps: DetailDeps) =>
  async (query: {
    id: string
    viewerId: string | null
    cursor?: string
    limit?: number
  }): Promise<
    Result<
      {
        id: string
        name: string
        description: string | null
        isPublic: boolean
        owner: { username: string }
        items: Array<Omit<CollectionPhotoRow, 'addedAt'> & { quality: ReturnType<typeof qualityFromLikes> }>
        nextCursor: string | null
      },
      SocialError
    >
  > => {
    const collection = await deps.repo.findById(query.id)
    if (!collection || (!collection.isPublic && collection.userId !== query.viewerId)) {
      return err({ kind: 'not_found' })
    }
    const after = query.cursor ? new Date(query.cursor) : undefined
    if (after && Number.isNaN(after.getTime())) {
      return err({ kind: 'invalid', field: 'cursor', reason: 'unknown' })
    }
    const limit = query.limit ?? COLLECTION_PAGE
    const [thresholds, rows] = await Promise.all([
      deps.thresholds(),
      deps.repo.listPhotos(collection.id, { after, limit: limit + 1 }),
    ])
    const page = rows.slice(0, limit)
    return ok({
      id: collection.id,
      name: collection.name,
      description: collection.description,
      isPublic: collection.isPublic,
      owner: { username: collection.ownerUsername },
      items: page.map(({ addedAt: _addedAt, ...rest }) => ({
        ...rest,
        quality: qualityFromLikes(rest.likes, thresholds),
      })),
      nextCursor: rows.length > limit ? page.at(-1)!.addedAt.toISOString() : null,
    })
  }

export const updateCollection =
  (deps: Deps) =>
  async (cmd: {
    actor: Actor
    id: string
    name?: string
    description?: string | null
    isPublic?: boolean
  }): Promise<Result<{ id: string; name: string; description: string | null; isPublic: boolean }, SocialError>> => {
    const verified = requireVerified(cmd.actor)
    if (!verified.ok) return verified
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active
    const existing = await deps.repo.findById(cmd.id)
    if (!existing || existing.userId !== cmd.actor.id) return err({ kind: 'not_found' })
    const updated = await deps.repo.update(cmd.id, {
      name: cmd.name,
      description: cmd.description,
      isPublic: cmd.isPublic,
    })
    if (!updated) return err({ kind: 'not_found' })
    return ok({
      id: updated.id,
      name: updated.name,
      description: updated.description,
      isPublic: updated.isPublic,
    })
  }

export const deleteCollection =
  (deps: Deps) =>
  async (cmd: { actor: Actor; id: string }): Promise<Result<void, SocialError>> => {
    const verified = requireVerified(cmd.actor)
    if (!verified.ok) return verified
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active
    const existing = await deps.repo.findById(cmd.id)
    if (!existing || existing.userId !== cmd.actor.id) return err({ kind: 'not_found' })
    await deps.repo.delete(cmd.id)
    return ok(undefined)
  }

/** Adds a public capture to the owner's collection (US-34.1): max 500 captures per collection. */
export const addPhotoToCollection =
  (deps: Deps) =>
  async (cmd: { actor: Actor; collectionId: string; photoId: string }): Promise<Result<void, SocialError>> => {
    const verified = requireVerified(cmd.actor)
    if (!verified.ok) return verified
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active
    const existing = await deps.repo.findById(cmd.collectionId)
    if (!existing || existing.userId !== cmd.actor.id) return err({ kind: 'not_found' })
    if (!(await deps.repo.isPublicPhoto(cmd.photoId))) return err({ kind: 'not_found' })
    const count = await deps.repo.countPhotos(cmd.collectionId)
    if (count >= MAX_PHOTOS_PER_COLLECTION) {
      return err({ kind: 'invalid', field: 'photos', reason: 'limit_reached' })
    }
    await deps.repo.addPhoto(cmd.collectionId, cmd.photoId)
    return ok(undefined)
  }

export const removePhotoFromCollection =
  (deps: Deps) =>
  async (cmd: { actor: Actor; collectionId: string; photoId: string }): Promise<Result<void, SocialError>> => {
    const verified = requireVerified(cmd.actor)
    if (!verified.ok) return verified
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active
    const existing = await deps.repo.findById(cmd.collectionId)
    if (!existing || existing.userId !== cmd.actor.id) return err({ kind: 'not_found' })
    await deps.repo.removePhoto(cmd.collectionId, cmd.photoId)
    return ok(undefined)
  }
