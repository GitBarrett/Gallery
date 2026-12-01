import { setResponseStatus } from 'h3'
import { LiftBody } from '../../../../../shared/contracts/moderation'
import { moderationOrThrow } from '../../../../modules/moderation'
import { requireContext } from '../../../../platform/auth-context'

// A suspension lifted before its end (US-53.1; annexe B): moderators and admins after the TOTP; 204.
export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, LiftBody.parse)
  moderationOrThrow(await container.moderation.liftSuspension({ actor, ...body }))
  setResponseStatus(event, 204)
})
