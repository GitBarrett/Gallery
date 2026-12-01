import { setResponseStatus } from 'h3'
import { BanBody } from '../../../../../shared/contracts/moderation'
import { moderationOrThrow } from '../../../../modules/moderation'
import { requireContext } from '../../../../platform/auth-context'

// A ban (US-53.3, US-53.4; annexe B): an admin after the TOTP and a reauthentication within 5 min; 204.
export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, BanBody.parse)
  moderationOrThrow(await container.moderation.ban({ actor, ...body }))
  setResponseStatus(event, 204)
})
