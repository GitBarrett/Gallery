import { z } from '../../../../../shared/contracts/zod'
import { CancelContestBody, type ContestSummary } from '../../../../../shared/contracts/contests'
import { orThrow } from '../../../../modules/contests'
import { requireContext } from '../../../../platform/auth-context'

const Params = z.strictObject({ id: z.uuid() })

export default defineEventHandler(async (event): Promise<ContestSummary> => {
  const { container, actor } = await requireContext(event)
  const { id } = await getValidatedRouterParams(event, Params.parse)
  const { reason } = await readValidatedBody(event, CancelContestBody.parse)
  return orThrow(await container.contests.cancel({ actor, id, reason }))
})
