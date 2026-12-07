import { avatarPath } from '../../../../shared/domain/avatar-file'
import { canEditComment, validateComment } from '../../../../shared/domain/comments'
import { qualityFromLikes, type Quality, type QualityThresholds } from '../../../../shared/domain/quality'
import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { RateLimiter, RateLimitRule } from '../../../platform/rate-limiter'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import { notSanctioned, requireVerified, type Actor } from '../../identity'
import { decodeCommentCursor, encodeCommentCursor } from '../domain/cursor'
import { LIKES_PER_HOUR, type SocialError } from './likes'
import type { CommentRow, CommentsRepository, StoredComment } from './ports'

// 08-securite.md § 8: 10 comments per 10 minutes per account (exact counters)
export const COMMENTS_PER_10_MIN: RateLimitRule = { name: 'comments', limit: 10, windowSeconds: 600 }
/** Accounts younger than this solve a Turnstile challenge to comment (US-31.5, 08 § 2). */
const YOUNG_ACCOUNT_MS = 24 * 60 * 60_000

type Deps = {
  repo: CommentsRepository
  uow: UnitOfWork<CommentsRepository>
  limiter: RateLimiter
  /** The Turnstile check of the identity module, for the form `comment`. */
  human: (token: string, ip: string | undefined) => Promise<boolean>
  clock: Clock
  thresholds: () => Promise<QualityThresholds>
}

export interface CommentView {
  id: string
  /** The root comment it answers (T-57y); null for a root one. */
  parentId: string | null
  /** « [deleted] », kept for its replies: no text, no author (Q117). */
  deleted: boolean
  body: string
  /** `quality`: of the author's best public capture, Poor without any (Q122: the colour of their name). */
  author: { username: string; avatarUrl: string | null; quality: Quality } | null
  createdAt: Date
  editedAt: Date | null
  likes: number
  liked: boolean
}

/** A root comment and its replies, oldest first, all shown (Q117). */
export type CommentThread = CommentView & { replies: CommentView[] }

const toView =
  (thresholds: QualityThresholds) =>
  (row: CommentRow): CommentView => ({
    id: row.id,
    parentId: row.parentId,
    deleted: row.deleted,
    body: row.deleted ? '' : row.body,
    author: row.deleted
      ? null
      : {
          username: row.username,
          avatarUrl: avatarPath(row.userId, row.avatarKey),
          quality: qualityFromLikes(row.authorBestLikes ?? 0, thresholds),
        },
    createdAt: row.createdAt,
    editedAt: row.editedAt,
    likes: row.likes,
    liked: row.liked,
  })

const mayComment = (actor: Actor) => {
  const verified = requireVerified(actor) // US-08.1
  return verified.ok ? notSanctioned(actor) : verified
}

/**
 * The thread answered (T-57y): none, or a comment of the same capture still shown or kept as « [deleted] », with the
 * root it hangs from (a reply to a reply joins the same thread); undefined if not.
 */
async function threadOf(deps: Deps, photoId: string, id: string | undefined) {
  if (!id) return { answered: null, parentId: null }
  const found = await deps.repo.find(id)
  if (!found || found.photoId !== photoId || !(found.shown || found.deleted)) return undefined
  return { answered: found, parentId: found.parentId ?? found.id }
}

/** Who is told (Q117): the author of the comment answered of the reply, the capture's author of a new comment, once. */
function toTell(actorId: string, photoAuthor: string, answered: StoredComment | null) {
  const repliedTo = answered && !answered.deleted ? answered.userId : undefined
  const told: { userId: string; reply?: true }[] = []
  if (repliedTo && repliedTo !== actorId) told.push({ userId: repliedTo, reply: true })
  if (photoAuthor !== actorId && photoAuthor !== repliedTo) told.push({ userId: photoAuthor })
  return told
}

// Turnstile for the first day of an account (US-31.5): a token solved for the form `comment`
async function humanEnough(deps: Deps, actor: Actor, token: string | undefined, ip: string | undefined) {
  const created = await deps.repo.accountCreatedAt(actor.id)
  const young = !created || deps.clock.now().getTime() - created.getTime() < YOUNG_ACCOUNT_MS
  return !young || (token !== undefined && (await deps.human(token, ip)))
}

/**
 * Comment (US-31.1, US-31.2, US-31.5; annexe B): a verified member who is not sanctioned writes 1 to 1 000
 * characters without an insult under a public capture, 10 every 10 minutes at most, with a Turnstile token the first
 * day of their account. The text is kept as written (the screen shows it as text); the author of the capture is told.
 */
export const postComment =
  (deps: Deps) =>
  async (cmd: {
    actor: Actor
    photoId: string
    body: string
    /** The comment answered (T-57y): a reply to a reply joins the same thread. */
    parentId?: string
    turnstileToken?: string
    ip?: string
  }): Promise<Result<CommentView, SocialError>> => {
    const allowed = mayComment(cmd.actor)
    if (!allowed.ok) return allowed
    const body = validateComment(cmd.body)
    if (!body.ok) return err({ kind: 'invalid', field: 'body', reason: body.error })
    const target = await deps.repo.target(cmd.photoId)
    if (!target?.public) return err({ kind: 'not_found' })
    const thread = await threadOf(deps, cmd.photoId, cmd.parentId)
    if (!thread) return err({ kind: 'invalid', field: 'parentId', reason: 'unknown' })
    const { answered, parentId } = thread
    if (!(await humanEnough(deps, cmd.actor, cmd.turnstileToken, cmd.ip)))
      return err({ kind: 'invalid', field: 'turnstileToken', reason: 'failed' })
    // Before the transaction: the counters use their own connection (a pool of one)
    const limit = await deps.limiter.consume(COMMENTS_PER_10_MIN, cmd.actor.id)
    if (!limit.allowed) return err({ kind: 'rate_limited', retryAfterSeconds: limit.retryAfterSeconds })
    const added = await deps.uow.run(async (repo, publish) => {
      const comment = await repo.add({ photoId: cmd.photoId, userId: cmd.actor.id, body: body.value, parentId })
      const told = { type: 'comment' as const, photoId: cmd.photoId, commentId: comment.id, actorId: cmd.actor.id }
      for (const { userId, reply } of toTell(cmd.actor.id, target.authorId, answered))
        publish({ topic: 'notifications', payload: { ...told, userId, ...(reply && { reply }) } })
      return comment
    })
    const { id, username, avatar } = cmd.actor
    return ok(
      toView(await deps.thresholds())({
        ...added,
        parentId,
        deleted: false,
        body: body.value,
        userId: id,
        username,
        avatarKey: avatar ?? null,
        editedAt: null,
        likes: 0,
        liked: false,
      }),
    )
  }

/** Edit (US-31.3): its author, within 15 minutes, with the same rules as a new comment; marked edited. */
export const editComment =
  (deps: Pick<Deps, 'repo' | 'clock'>) => async (cmd: { actor: Actor; commentId: string; body: string }) => {
    const allowed = mayComment(cmd.actor) // annexe B: a suspended member no longer edits either
    if (!allowed.ok) return allowed
    const body = validateComment(cmd.body)
    const comment = await deps.repo.find(cmd.commentId)
    if (!comment || comment.deleted) return err<SocialError>({ kind: 'not_found' })
    if (comment.userId !== cmd.actor.id) return err<SocialError>({ kind: 'forbidden', reason: 'not_author' })
    const now = deps.clock.now()
    if (!canEditComment(comment.createdAt, now)) return err<SocialError>({ kind: 'forbidden', reason: 'edit_window' })
    if (!body.ok) return err<SocialError>({ kind: 'invalid', field: 'body', reason: body.error })
    await deps.repo.edit(comment.id, body.value, now)
    return ok({ id: comment.id, body: body.value, editedAt: now })
  }

/**
 * Delete (US-31.4; annexe B): the author of the comment or of its capture, sanctioned or not, deletes it for good;
 * the moderators go through the moderation (T-50). A root comment with replies stays as « [deleted] » for them, gone
 * with its last reply (Q117).
 */
export const deleteComment =
  (deps: Pick<Deps, 'repo' | 'clock'>) =>
  async (cmd: { actor: Actor; commentId: string }): Promise<Result<undefined, SocialError>> => {
    const comment = await deps.repo.find(cmd.commentId)
    if (!comment || comment.deleted) return err({ kind: 'not_found' })
    if (![comment.userId, comment.photoAuthorId].includes(cmd.actor.id))
      return err({ kind: 'forbidden', reason: 'not_author' })
    if (!comment.parentId && (await deps.repo.replyCount(comment.id)) > 0) {
      await deps.repo.tombstone(comment.id, deps.clock.now())
      return ok(undefined)
    }
    await deps.repo.remove(comment.id)
    const root = comment.parentId ? await deps.repo.find(comment.parentId) : null
    if (root?.deleted && (await deps.repo.replyCount(root.id)) === 0) await deps.repo.remove(root.id)
    return ok(undefined)
  }

/**
 * The comments of a public capture (US-31.1; public read), newest first, by pages of `limit`, each with all its
 * replies oldest first (T-57y); with the likes the member reading it gave (T-57x).
 */
export const listComments =
  (deps: Pick<Deps, 'repo' | 'thresholds'>) =>
  async (cmd: {
    photoId: string
    cursor?: string
    limit: number
    viewerId?: string
  }): Promise<Result<{ items: CommentThread[]; nextCursor: string | null }, SocialError>> => {
    const after = cmd.cursor ? decodeCommentCursor(cmd.cursor) : undefined
    if (after === null) return err({ kind: 'invalid', field: 'cursor', reason: 'unknown' })
    const target = await deps.repo.target(cmd.photoId)
    if (!target?.public) return err({ kind: 'not_found' })
    const rows = await deps.repo.list(cmd.photoId, after, cmd.limit + 1, cmd.viewerId)
    const page = rows.slice(0, cmd.limit)
    const last = page.at(-1)
    const replies = await deps.repo.replies(
      page.map((row) => row.id),
      cmd.viewerId,
    )
    const view = toView(await deps.thresholds())
    return ok({
      items: page.map((row) => ({
        ...view(row),
        replies: replies.filter((reply) => reply.parentId === row.id).map(view),
      })),
      nextCursor: rows.length > cmd.limit && last ? encodeCommentCursor(last) : null,
    })
  }

type Liked = { liked: boolean; likes: number }

/**
 * Like of a comment (T-57x, Q116): as for a capture (US-30), a member who is not sanctioned likes a visible comment
 * of another member under a public capture, once, within the same 120 likes an hour; nobody is told. Unlike: the
 * same rules but the limit.
 */
export const likeComment =
  (deps: { uow: UnitOfWork<CommentsRepository>; limiter: RateLimiter }) =>
  async (cmd: { actor: Actor; commentId: string; like: boolean }): Promise<Result<Liked, SocialError>> => {
    const allowed = notSanctioned(cmd.actor)
    if (!allowed.ok) return allowed
    if (cmd.like) {
      // Before the transaction: the counters use their own connection (a pool of one)
      const limit = await deps.limiter.consume(LIKES_PER_HOUR, cmd.actor.id)
      if (!limit.allowed) return err({ kind: 'rate_limited', retryAfterSeconds: limit.retryAfterSeconds })
    }
    return deps.uow.run(async (repo) => {
      const comment = await repo.find(cmd.commentId)
      if (!comment?.shown) return err({ kind: 'not_found' })
      if (cmd.like && comment.userId === cmd.actor.id) return err({ kind: 'forbidden', reason: 'owner' })
      const { likes } = cmd.like
        ? await repo.addLike(cmd.actor.id, comment.id)
        : await repo.removeLike(cmd.actor.id, comment.id)
      return ok({ liked: cmd.like, likes })
    })
  }
