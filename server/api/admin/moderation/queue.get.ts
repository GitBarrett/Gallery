import type { QueueResponse } from '../../../../shared/contracts/moderation'
import { moderationOrThrow, queueItemView } from '../../../modules/moderation'
import { requireContext } from '../../../platform/auth-context'

// Moderation queue (US-52.1; 08-securite.md annexe B): moderators and admins after the TOTP, oldest first.
export default defineEventHandler(async (event): Promise<QueueResponse> => {
  const { container, actor } = await requireContext(event)
  return { items: moderationOrThrow(await container.moderation.queue({ actor })).map(queueItemView) }
})
