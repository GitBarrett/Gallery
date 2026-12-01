import type { QueueResponse } from '../../../../shared/contracts/moderation'
import { moderationOrThrow, type QueueItem } from '../../../modules/moderation'
import { requireContext } from '../../../platform/auth-context'

// Moderation queue (US-52.1; 08-securite.md annexe B): moderators and admins after the TOTP, oldest first.
export default defineEventHandler(async (event): Promise<QueueResponse> => {
  const { container, actor } = await requireContext(event)
  const items: QueueItem[] = moderationOrThrow(await container.moderation.queue({ actor }))
  return {
    items: items.map(({ authorId: _, authorUsername, since, reports, ...item }) => ({
      ...item,
      author: authorUsername,
      since: since.toISOString(),
      reports: reports.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    })),
  }
})
