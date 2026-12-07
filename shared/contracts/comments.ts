import { z } from 'zod'
import { QUALITIES } from '../domain/quality'

/** GET /api/photos/{id}/comments (US-31.1): newest first, `cursor` the `nextCursor` of the previous page. */
export const CommentsQuery = z.strictObject({
  cursor: z.string().min(1).max(200).optional(),
  limit: z.coerce.number().int().min(1).max(60).default(30),
})

/**
 * POST /api/photos/{id}/comments, PATCH /api/comments/{id} (US-31): the text, checked by the server (1 to 1 000
 * characters, insults); `turnstileToken` for an account of less than 24 hours (US-31.5).
 */
export const CommentBody = z.strictObject({
  body: z.string().max(4000),
  /** The comment answered (T-57y); a reply to a reply joins its thread. */
  parentId: z.uuid().optional(),
  turnstileToken: z.string().min(1).max(2048).optional(),
})
export type CommentBody = z.infer<typeof CommentBody>

export const CommentParams = z.strictObject({ id: z.uuid() })

/** A comment: its text as written, to show as text only (US-31.1). */
export const CommentItem = z.strictObject({
  id: z.uuid(),
  /** The root comment it answers; null for a root one (T-57y). */
  parentId: z.uuid().nullable(),
  /** « [deleted] », kept for its replies: empty text, no author (Q117). */
  deleted: z.boolean(),
  body: z.string(),
  // Q122: `quality` of the author's best public capture, the colour of their name
  author: z
    .strictObject({ username: z.string(), avatarUrl: z.string().nullable(), quality: z.enum(QUALITIES) })
    .nullable(),
  createdAt: z.iso.datetime(),
  editedAt: z.iso.datetime().nullable(),
  /** Its likes, and whether the member reading the list gave one (false for a visitor, T-57x). */
  likes: z.int().min(0),
  liked: z.boolean(),
})
export type CommentItem = z.infer<typeof CommentItem>

/** A root comment and all its replies, oldest first (T-57y). */
export const CommentThread = CommentItem.extend({ replies: z.array(CommentItem) })
export type CommentThread = z.infer<typeof CommentThread>

export const CommentsResponse = z.strictObject({ items: z.array(CommentThread), nextCursor: z.string().nullable() })
export type CommentsResponse = z.infer<typeof CommentsResponse>

/** PATCH answer: the text kept and the date of the edit (« edited », US-31.3). */
export const CommentEdited = z.strictObject({ id: z.uuid(), body: z.string(), editedAt: z.iso.datetime() })
export type CommentEdited = z.infer<typeof CommentEdited>
