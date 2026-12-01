import { setResponseStatus } from 'h3'
import { ReauthBody } from '../../../shared/contracts/auth'
import { orThrow } from '../../modules/identity'
import { requireContext, sessionIdOf } from '../../platform/auth-context'

// Reauthentication (08-securite.md § 3, US-55.4): 401 without a session, 204 once sessions.reauth_at is updated.
export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, ReauthBody.parse)
  const sessionId = (await sessionIdOf(event))!
  orThrow(await container.identity.reauth({ actor, sessionId, ...body }))
  setResponseStatus(event, 204)
})
