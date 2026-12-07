import { z } from '../../../../shared/contracts/zod'
import { UpdateContestBody, type ContestSummary } from '../../../../shared/contracts/contests'
import { orThrow } from '../../../modules/contests'
import { requireContext } from '../../../platform/auth-context'

const Params = z.strictObject({ id: z.uuid() })

export default defineEventHandler(async (event): Promise<ContestSummary> => {
  const { container, actor } = await requireContext(event)
  const { id } = await getValidatedRouterParams(event, Params.parse)
  const body = await readValidatedBody(event, UpdateContestBody.parse)
  return orThrow(await container.contests.update({ actor, id, ...body }))
})
