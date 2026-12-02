import { PromoteWaitlistParams, type AdminInviteResponse } from '../../../../../shared/contracts/admin'
import { orThrow } from '../../../../modules/identity'
import { requireContext } from '../../../../platform/auth-context'

export default defineEventHandler(async (event): Promise<AdminInviteResponse> => {
  const { container, actor } = await requireContext(event)
  const { id } = await getValidatedRouterParams(event, PromoteWaitlistParams.parse)
  const res = orThrow(await container.identity.promoteWaitlistEntry({ actor, id }))
  return { id: res.id, expiresAt: res.expiresAt.toISOString() }
})
