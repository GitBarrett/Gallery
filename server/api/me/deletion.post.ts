import { orThrow } from '../../modules/identity'
import { endCookieSession, requireContext } from '../../platform/auth-context'

// Deletion of the signed-in member's account (US-09.1): 401 without a session, 403 `reauth_required` without a
// reauthentication of less than 5 min; then every session ends, this cookie too.
export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  orThrow(await container.identity.requestDeletion({ actor }))
  await endCookieSession(event)
  return sendNoContent(event)
})
