import { setResponseStatus } from 'h3'
import { SanctionBody } from '../../../../../shared/contracts/moderation'
import { moderationOrThrow } from '../../../../modules/moderation'
import { requireContext } from '../../../../platform/auth-context'

// A warning or a suspension (US-53.1; annexe B): moderators and admins after the TOTP; 204.
export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, SanctionBody.parse)
  moderationOrThrow(await container.moderation.sanction({ actor, ...body }))
  setResponseStatus(event, 204)
})
