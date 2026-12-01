import { AdminUsersQuery, type AdminUsersResponse } from '../../../../shared/contracts/admin'
import { orThrow } from '../../../modules/identity'
import { requireContext } from '../../../platform/auth-context'

// Account search of the administration (US-55; 08-securite.md annexe B): staff after the TOTP.
export default defineEventHandler(async (event): Promise<AdminUsersResponse> => {
  const { container, actor } = await requireContext(event)
  const { q } = await getValidatedQuery(event, AdminUsersQuery.parse)
  return { items: orThrow(await container.identity.searchUsers({ actor, query: q })) }
})
