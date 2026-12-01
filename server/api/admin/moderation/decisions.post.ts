import { setResponseStatus } from 'h3'
import { DecisionBody } from '../../../../shared/contracts/moderation'
import { moderationOrThrow } from '../../../modules/moderation'
import { requireContext } from '../../../platform/auth-context'

// A reasoned decision (US-52.2, Digital Services Act; annexe B): moderators and admins after the TOTP; 204.
export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, DecisionBody.parse)
  moderationOrThrow(await container.moderation.decide({ actor, ...body }))
  setResponseStatus(event, 204)
})
