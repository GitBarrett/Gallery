import { CaptureParams, type QueueItem } from '../../../../../shared/contracts/moderation'
import { moderationOrThrow, queueItemView } from '../../../../modules/moderation'
import { requireContext } from '../../../../platform/auth-context'

// A capture found from an email appeal (US-52.6; annexe B): moderators and admins after the TOTP, any status.
export default defineEventHandler(async (event): Promise<QueueItem> => {
  const { container, actor } = await requireContext(event)
  const { id } = await getValidatedRouterParams(event, CaptureParams.parse)
  return queueItemView(moderationOrThrow(await container.moderation.inspect({ actor, photoId: id })))
})
