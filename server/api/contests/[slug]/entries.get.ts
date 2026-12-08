import { z } from '../../../../shared/contracts/zod'
import type { ContestEntriesResponse } from '../../../../shared/contracts/contests'
import { orThrow } from '../../../modules/contests'
import { AppError } from '../../../platform/http-errors'

const Params = z.strictObject({ slug: z.string().min(1).max(64) })

export default defineEventHandler(async (event): Promise<ContestEntriesResponse> => {
  const { container } = event.context
  if (!(await container.settings())['features.contests']) throw new AppError('NOT_FOUND', 'Not found')
  const { slug } = await getValidatedRouterParams(event, Params.parse)
  return orThrow(await container.contests.listEntries({ slug }))
})
