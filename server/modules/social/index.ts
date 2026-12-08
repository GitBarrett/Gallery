// social module (03-architecture.md § Modules): likes now, then comments, follows and collections. Depends on identity
// through its index.ts only.
export type {
  CollectionPhotoRow,
  CollectionsRepository,
  CollectionSummaryRow,
  CommentRow,
  CommentsRepository,
  FollowTarget,
  FollowsRepository,
  LikesRepository,
  LikeTarget,
  StoredCollection,
  StoredComment,
  SuggestedAuthor,
} from './application/ports'
export {
  addPhotoToCollection,
  createCollection,
  deleteCollection,
  getCollection,
  listMyCollections,
  listUserCollections,
  MAX_COLLECTIONS_PER_USER,
  MAX_PHOTOS_PER_COLLECTION,
  removePhotoFromCollection,
  updateCollection,
} from './application/collections'
export { drizzleCollectionsRepository } from './infrastructure/drizzle-collections-repository'
export {
  followUser,
  FOLLOW_SUGGESTIONS,
  getFollowState,
  suggestedPhotographers,
  unfollowUser,
} from './application/follows'
export { drizzleFollowsRepository } from './infrastructure/drizzle-follows-repository'
export {
  COMMENTS_PER_10_MIN,
  deleteComment,
  editComment,
  likeComment,
  listComments,
  postComment,
  type CommentThread,
  type CommentView,
} from './application/comments'
export { drizzleCommentsRepository } from './infrastructure/drizzle-comments-repository'
export { LIKES_PER_HOUR, likePhoto, unlikePhoto, viewLike, type SocialError } from './application/likes'
export { drizzleLikesRepository } from './infrastructure/drizzle-likes-repository'
export { orThrow } from './interface/social-http'
