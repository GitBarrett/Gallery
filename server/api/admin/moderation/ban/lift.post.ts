import { setResponseStatus } from 'h3'
import { LiftBody } from '../../../../../shared/contracts/moderation'
import { moderationOrThrow } from '../../../../modules/moderation'
import { requireContext } from '../../../../platform/auth-context'

// A ban lifted (US-53.4; annexe B): an admin after the TOTP and a reauthentication within 5 min; 204.
export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, LiftBody.parse)
  moderationOrThrow(await container.moderation.liftBan({ actor, ...body }))
  setResponseStatus(event, 204)
})
