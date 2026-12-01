import { setResponseStatus } from 'h3'
import { AdminUserParams } from '../../../../../shared/contracts/admin'
import { orThrow } from '../../../../modules/identity'
import { requireContext } from '../../../../platform/auth-context'

// Another admin resets a staff TOTP (US-55.5, US-58.1): admin, TOTP, reauthentication < 5 min; 204.
export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const { id } = await getValidatedRouterParams(event, AdminUserParams.parse)
  orThrow(await container.identity.resetUserMfa({ actor, targetUserId: id }))
  setResponseStatus(event, 204)
})
