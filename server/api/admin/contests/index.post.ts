import { CreateContestBody, type ContestSummary } from '../../../../shared/contracts/contests'
import { orThrow } from '../../../modules/contests'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event): Promise<ContestSummary> => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, CreateContestBody.parse)
  const created = orThrow(await container.contests.create({ actor, ...body }))
  setResponseStatus(event, 201)
  return created
})
