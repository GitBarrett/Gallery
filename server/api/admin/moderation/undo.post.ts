import { setResponseStatus } from 'h3'
import { UndoBody } from '../../../../shared/contracts/moderation'
import { moderationOrThrow } from '../../../modules/moderation'
import { requireContext } from '../../../platform/auth-context'

// Undo of a capture's removal (US-52.6; annexe B): moderators and admins after the TOTP; 204, files back by the queue.
export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, UndoBody.parse)
  moderationOrThrow(await container.moderation.undo({ actor, ...body }))
  setResponseStatus(event, 204)
})
