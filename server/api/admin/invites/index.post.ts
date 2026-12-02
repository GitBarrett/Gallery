import { AdminInviteBody, type AdminInviteResponse } from '../../../../shared/contracts/admin'
import { orThrow } from '../../../modules/identity'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event): Promise<AdminInviteResponse> => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, AdminInviteBody.parse)
  const res = orThrow(await container.identity.sendBetaInvite({ actor, ...body }))
  return { id: res.id, expiresAt: res.expiresAt.toISOString() }
})
