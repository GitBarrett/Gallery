import type { ContestsListResponse } from '../../../../shared/contracts/contests'
import { orThrow } from '../../../modules/contests'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event): Promise<ContestsListResponse> => {
  const { container, actor } = await requireContext(event)
  return { items: orThrow(await container.contests.listAdmin({ actor })) }
})
