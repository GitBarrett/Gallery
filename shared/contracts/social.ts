import { QUALITIES } from '../domain/quality'
import { z } from './zod'

/** PUT/DELETE /api/users/{username}/follow (US-33.1, v1.x): follow state and follower count. */
export const FollowStateResponse = z.strictObject({
  following: z.boolean(),
  followers: z.int().min(0),
})
export type FollowStateResponse = z.infer<typeof FollowStateResponse>

export const SuggestedPhotographer = z.strictObject({
  username: z.string(),
  avatarUrl: z.string().nullable(),
  capturesCount: z.int().min(0),
})
export type SuggestedPhotographer = z.infer<typeof SuggestedPhotographer>

/** GET /api/feed (US-33.1, US-33.3, v1.x): followed photographers' captures, or 6 suggestions when empty. */
export const FollowingFeedResponse = z.strictObject({
  items: z.array(
    z.strictObject({
      id: z.uuid(),
      title: z.string(),
      width: z.int(),
      height: z.int(),
      author: z.strictObject({ username: z.string() }),
      zone: z.strictObject({ slug: z.string(), nameEn: z.string(), nameFr: z.string() }).nullable(),
      likes: z.int(),
      quality: z.enum(QUALITIES),
      publishedAt: z.iso.datetime(),
    }),
  ),
  nextCursor: z.string().nullable(),
  suggestions: z.array(SuggestedPhotographer).default([]),
})
export type FollowingFeedResponse = z.infer<typeof FollowingFeedResponse>

/** POST /api/collections (US-34.1, v1.x, T-61). */
export const CreateCollectionBody = z.strictObject({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).nullable().optional(),
  isPublic: z.boolean().default(false),
})
export type CreateCollectionBody = z.infer<typeof CreateCollectionBody>

/** PATCH /api/collections/{id} (US-34, v1.x, T-61). */
export const UpdateCollectionBody = z.strictObject({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  isPublic: z.boolean().optional(),
})
export type UpdateCollectionBody = z.infer<typeof UpdateCollectionBody>

/** POST /api/collections/{id}/photos (US-34.1, v1.x, T-61). */
export const AddCollectionPhotoBody = z.strictObject({
  photoId: z.uuid(),
})
export type AddCollectionPhotoBody = z.infer<typeof AddCollectionPhotoBody>

export const CollectionSummary = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  isPublic: z.boolean(),
  photoCount: z.int().min(0),
  coverPhotoId: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
})
export type CollectionSummary = z.infer<typeof CollectionSummary>

/** GET /api/collections and GET /api/users/{username}/collections. */
export const CollectionsResponse = z.strictObject({
  items: z.array(CollectionSummary),
})
export type CollectionsResponse = z.infer<typeof CollectionsResponse>

/** GET /api/collections/{id} (US-34.1, US-34.2, US-34.3). */
export const CollectionDetailResponse = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  isPublic: z.boolean(),
  owner: z.strictObject({ username: z.string() }),
  items: FollowingFeedResponse.shape.items,
  nextCursor: z.string().nullable(),
})
export type CollectionDetailResponse = z.infer<typeof CollectionDetailResponse>
