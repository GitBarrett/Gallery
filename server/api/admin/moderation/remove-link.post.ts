import { setResponseStatus } from 'h3'
import { RemoveLinkBody } from '../../../../shared/contracts/moderation'
import { moderationOrThrow } from '../../../modules/moderation'
import { requireContext } from '../../../platform/auth-context'

// An abusive social link removed from a profile (US-82.6; annexe B): moderators and admins after the TOTP; 204.
// POST, not DELETE: the Workers runtime cannot read the body of a DELETE (« Readable.asyncIterator is not implemented »)
export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, RemoveLinkBody.parse)
  moderationOrThrow(await container.moderation.removeLink({ actor, ...body }))
  setResponseStatus(event, 204)
})
