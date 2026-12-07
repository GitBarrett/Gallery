import type { Clock } from '../../server/platform/clock'
import type { CommentsRepository } from '../../server/modules/social'

type Stored = {
  id: string
  photoId: string
  userId: string
  body: string
  createdAt: Date
  editedAt: Date | null
  likedBy: Set<string>
  parentId: string | null
  deletedAt: Date | null
}

/**
 * In-memory CommentsRepository for use case tests: `captures` by id with their author and visibility, `accounts` with
 * their creation date; the comments, the counters of the captures.
 */
export function inMemoryCommentsRepository(
  clock: Clock,
  captures: Record<string, { authorId: string; public?: boolean }>,
  accounts: Record<string, Date> = {},
  /** The most likes of a public capture by author (Q122); none: null. */
  bestLikes: Record<string, number> = {},
) {
  const comments = new Map<string, Stored>()
  const row = ({ likedBy, deletedAt, ...c }: Stored, viewerId?: string) => ({
    ...c,
    deleted: deletedAt !== null,
    username: `name-of-${c.userId}`,
    avatarKey: null,
    authorBestLikes: bestLikes[c.userId] ?? null,
    likes: likedBy.size,
    liked: viewerId !== undefined && likedBy.has(viewerId),
  })
  const counts = new Map(Object.keys(captures).map((id) => [id, 0]))
  let n = 0
  const repo: CommentsRepository = {
    async target(photoId) {
      const capture = captures[photoId]
      return capture ? { authorId: capture.authorId, public: capture.public ?? true } : null
    },
    async accountCreatedAt(userId) {
      return accounts[userId] ?? new Date('2026-01-01T00:00:00Z')
    },
    async add({ photoId, userId, body, parentId }) {
      const id = `0193a000-0000-7000-8000-${String(++n).padStart(12, '0')}`
      const createdAt = clock.now()
      const fresh = { editedAt: null, likedBy: new Set<string>(), parentId: parentId ?? null, deletedAt: null }
      comments.set(id, { id, photoId, userId, body, createdAt, ...fresh })
      counts.set(photoId, counts.get(photoId)! + 1)
      return { id, createdAt, authorBestLikes: bestLikes[userId] ?? null }
    },
    async find(id) {
      const c = comments.get(id)
      return c
        ? {
            id,
            photoId: c.photoId,
            userId: c.userId,
            photoAuthorId: captures[c.photoId]!.authorId,
            createdAt: c.createdAt,
            shown: !c.deletedAt && (captures[c.photoId]!.public ?? true),
            parentId: c.parentId,
            deleted: c.deletedAt !== null,
          }
        : null
    },
    async edit(id, body, at) {
      Object.assign(comments.get(id)!, { body, editedAt: at })
    },
    async remove(id) {
      const c = comments.get(id)
      if (!c) return false
      for (const gone of [c, ...[...comments.values()].filter((r) => r.parentId === id)]) {
        comments.delete(gone.id)
        if (!gone.deletedAt) counts.set(gone.photoId, counts.get(gone.photoId)! - 1)
      }
      return true
    },
    async replyCount(id) {
      return [...comments.values()].filter((c) => c.parentId === id).length
    },
    async tombstone(id, at) {
      const c = comments.get(id)!
      if (c.deletedAt) return
      Object.assign(c, { deletedAt: at, body: '' })
      counts.set(c.photoId, counts.get(c.photoId)! - 1)
    },
    async replies(rootIds, viewerId) {
      return [...comments.values()]
        .filter((c) => c.parentId !== null && rootIds.includes(c.parentId))
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
        .map((c) => row(c, viewerId))
    },
    async list(photoId, after, limit, viewerId) {
      return [...comments.values()]
        .filter((c) => c.photoId === photoId && c.parentId === null)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id))
        .filter(
          (c) => !after || c.createdAt < after.createdAt || (+c.createdAt === +after.createdAt && c.id < after.id),
        )
        .slice(0, limit)
        .map((c) => row(c, viewerId))
    },
    async addLike(userId, commentId) {
      const likedBy = comments.get(commentId)!.likedBy
      const changed = !likedBy.has(userId)
      likedBy.add(userId)
      return { changed, likes: likedBy.size }
    },
    async removeLike(userId, commentId) {
      const likedBy = comments.get(commentId)!.likedBy
      const changed = likedBy.delete(userId)
      return { changed, likes: likedBy.size }
    },
  }
  return { repo, comments, counts }
}
