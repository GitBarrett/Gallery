import { z } from './zod'

/**
 * One entry of the Quest log (GET /api/notifications, US-35.3). Usernames and titles are read at display time (Q69):
 * an entry whose member or capture is gone is not listed.
 */
export const NotificationItem = z.strictObject({
  id: z.uuid(),
  type: z.enum(['like', 'comment', 'follow', 'moderation', 'quality', 'contest']),
  read: z.boolean(),
  createdAt: z.iso.datetime(),
  /** The member behind it (the latest liker of a group), null for moderation, quality and contest entries. */
  actor: z.string().nullable(),
  /** Other likers of a group: « {actor} and {others} others liked… » (US-35.2). */
  others: z.int().min(0),
  photoId: z.uuid().nullable(),
  /** Null: capture without title yet, or no capture. */
  photoTitle: z.string().nullable(),
  /** Moderation outcome, quality tier or contest event. */
  detail: z.string().nullable(),
  /** A moderator's decision: its reason and the rule of the Terms (Digital Services Act); null when automatic. */
  reason: z.string().nullable(),
  rule: z.string().nullable(),
  /** The decision is about the member's comment on the capture. */
  onComment: z.boolean(),
  /** The social link a moderator removed (T-51d). */
  platform: z.string().nullable(),
  /** End of a suspension (T-52a). */
  until: z.iso.datetime().nullable(),
})
export type NotificationItem = z.infer<typeof NotificationItem>

export const NotificationsResponse = z.strictObject({ notifications: z.array(NotificationItem) })
export type NotificationsResponse = z.infer<typeof NotificationsResponse>

/** GET /api/notifications/unread-count: the bell's counter (US-35.1). */
export const UnreadCountResponse = z.strictObject({ unread: z.int().min(0) })
export type UnreadCountResponse = z.infer<typeof UnreadCountResponse>

/** POST /api/notifications/{id}/read */
export const NotificationParams = z.strictObject({ id: z.uuid() })
