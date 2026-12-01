import type { QueueItem as QueueItemView } from '../../../../shared/contracts/moderation'
import type { QueueItem } from '../application/ports'

/** A queue item as the API answers it: the author's username, the dates in ISO. */
export const queueItemView = ({ authorId: _, authorUsername, since, reports, ...item }: QueueItem): QueueItemView => ({
  ...item,
  author: authorUsername,
  since: since.toISOString(),
  reports: reports.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
})
