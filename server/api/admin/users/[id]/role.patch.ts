import { AdminUserParams, SetRoleBody, type AdminUser } from '../../../../../shared/contracts/admin'
import { orThrow } from '../../../../modules/identity'
import { requireContext } from '../../../../platform/auth-context'

// Promotion and demotion (US-55.1, US-55.3, US-58.1; 08-securite.md annexe B): admin, TOTP, reauthentication < 5 min.
export default defineEventHandler(async (event): Promise<AdminUser> => {
  const { container, actor } = await requireContext(event)
  const { id } = await getValidatedRouterParams(event, AdminUserParams.parse)
  const { role } = await readValidatedBody(event, SetRoleBody.parse)
  return orThrow(await container.identity.setUserRole({ actor, targetUserId: id, role }))
})
