/** A capture that may be liked: its author, and whether it is public (published, rule of the grids). */
export interface LikeTarget {
  authorId: string
  public: boolean
}

/** A comment as its rules need it: its author, its capture and the capture's author (US-31.3, US-31.4). */
export interface StoredComment {
  id: string
  photoId: string
  userId: string
  photoAuthorId: string
  createdAt: Date
  /** Visible, not deleted, under a public capture: it may be liked or answered (T-57x, T-57y). */
  shown: boolean
  /** The root comment it answers; null for a root one (T-57y). */
  parentId: string | null
  /** Kept as « [deleted] » for its replies (Q117). */
  deleted: boolean
}

/** A comment of a list (US-31.1): its text as written, its author as shown. */
export interface CommentRow {
  id: string
  parentId: string | null
  /** « [deleted] »: its text is empty, its author not shown (Q117). */
  deleted: boolean
  body: string
  userId: string
  username: string
  avatarKey: string | null
  /** Most likes of one of the author's public captures, null without any (Q122: the colour of their name). */
  authorBestLikes: number | null
  createdAt: Date
  editedAt: Date | null
  likes: number
  /** Liked by the member reading the list; false for a visitor (T-57x). */
  liked: boolean
}

/** Port: the comments of the social module and the counter of the captures they change. */
export interface CommentsRepository {
  target(photoId: string): Promise<LikeTarget | null>
  /** When the account was created (Turnstile for the first day, US-31.5); null for an unknown one. */
  accountCreatedAt(userId: string): Promise<Date | null>
  /** Adds the comment and one to the counter of its capture; its id and date. */
  add(comment: {
    photoId: string
    userId: string
    body: string
    parentId?: string | null
  }): Promise<{ id: string; createdAt: Date; authorBestLikes: number | null }>
  find(id: string): Promise<StoredComment | null>
  edit(id: string, body: string, at: Date): Promise<void>
  /** Deletes the comment for good (its replies with it) and takes it from the counter; false if it was gone. */
  remove(id: string): Promise<boolean>
  /** The visible replies of a root comment (T-57y). */
  replyCount(id: string): Promise<number>
  /** Keeps the comment as « [deleted] » for its replies: text emptied, taken from the counter (Q117). */
  tombstone(id: string, at: Date): Promise<void>
  /**
   * The visible root comments of a capture whose author is neither banned nor leaving, newest first, after the keyset
   * `after` when given, `limit` at most.
   */
  list(
    photoId: string,
    after: { createdAt: Date; id: string } | undefined,
    limit: number,
    viewerId?: string,
  ): Promise<CommentRow[]>
  /** The visible replies of these root comments, oldest first, same authors rule as `list` (T-57y). */
  replies(rootIds: string[], viewerId?: string): Promise<CommentRow[]>
  /** Adds the like of the member once; `changed` false when it was there already; `likes`: the counter after. */
  addLike(userId: string, commentId: string): Promise<{ changed: boolean; likes: number }>
  /** Removes the like if there; `likes`: the counter after. */
  removeLike(userId: string, commentId: string): Promise<{ changed: boolean; likes: number }>
}

/** Port: the likes of the social module and the counter of the captures they change. */
export interface LikesRepository {
  target(photoId: string): Promise<LikeTarget | null>
  /** Adds the like once (US-30.3); `changed` false when it was there already; `likes`: the counter after. */
  add(userId: string, photoId: string): Promise<{ changed: boolean; likes: number }>
  /** Removes the like if there; `likes`: the counter after. */
  remove(userId: string, photoId: string): Promise<{ changed: boolean; likes: number }>
  /** Whether the member likes the capture, and its counter (the photo page is cached for everyone). */
  state(userId: string, photoId: string): Promise<{ liked: boolean; likes: number }>
  /** Records that the author was told of `tier` (0–4); false when they already were of it or a higher one. */
  raiseNotifiedTier(photoId: string, tier: number): Promise<boolean>
}

export interface FollowTarget {
  id: string
  username: string
}

export interface SuggestedAuthor {
  username: string
  avatarKey: string | null
  capturesCount: number
}

/** Port: photographer follows (US-33, T-60). */
export interface FollowsRepository {
  findTarget(username: string): Promise<FollowTarget | null>
  follow(followerId: string, followedId: string): Promise<{ changed: boolean; followers: number }>
  unfollow(followerId: string, followedId: string): Promise<{ followers: number }>
  state(followerId: string | null, followedId: string): Promise<{ following: boolean; followers: number }>
  suggestedPhotographers(viewerId: string, limit: number): Promise<SuggestedAuthor[]>
}

export interface StoredCollection {
  id: string
  userId: string
  ownerUsername: string
  name: string
  description: string | null
  isPublic: boolean
  createdAt: Date
}

export interface CollectionSummaryRow {
  id: string
  name: string
  description: string | null
  isPublic: boolean
  photoCount: number
  coverPhotoId: string | null
  createdAt: Date
}

export interface CollectionPhotoRow {
  id: string
  title: string
  width: number
  height: number
  author: { username: string }
  zone: { slug: string; nameEn: string; nameFr: string } | null
  likes: number
  publishedAt: Date
  addedAt: Date
}

/** Port: member collections (US-34, US-12.2, T-61). */
export interface CollectionsRepository {
  countByUser(userId: string): Promise<number>
  listByUser(userId: string, publicOnly: boolean): Promise<CollectionSummaryRow[]>
  findOwnerByUsername(username: string): Promise<{ id: string; username: string } | null>
  create(input: {
    userId: string
    name: string
    description: string | null
    isPublic: boolean
  }): Promise<StoredCollection>
  findById(id: string): Promise<StoredCollection | null>
  update(
    id: string,
    patch: { name?: string; description?: string | null; isPublic?: boolean },
  ): Promise<StoredCollection | null>
  delete(id: string): Promise<boolean>
  countPhotos(collectionId: string): Promise<number>
  isPublicPhoto(photoId: string): Promise<boolean>
  addPhoto(collectionId: string, photoId: string): Promise<void>
  removePhoto(collectionId: string, photoId: string): Promise<boolean>
  listPhotos(collectionId: string, query: { after?: Date; limit: number }): Promise<CollectionPhotoRow[]>
}
