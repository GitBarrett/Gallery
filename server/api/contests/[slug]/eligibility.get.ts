import { z } from '../../../../shared/contracts/zod'
import type { ContestEligibilityResponse } from '../../../../shared/contracts/contests'
import { orThrow } from '../../../modules/contests'
import { requireContext } from '../../../platform/auth-context'
import { AppError } from '../../../platform/http-errors'

const Params = z.strictObject({ slug: z.string().min(1).max(64) })

export default defineEventHandler(async (event): Promise<ContestEligibilityResponse> => {
  const { container, actor } = await requireContext(event)
  if (!(await container.settings())['features.contests']) throw new AppError('NOT_FOUND', 'Not found')
  const { slug } = await getValidatedRouterParams(event, Params.parse)
  return orThrow(await container.contests.eligibility({ slug, actor }))
})
