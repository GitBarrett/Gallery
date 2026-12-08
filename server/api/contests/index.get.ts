import type { ContestsListResponse } from '../../../shared/contracts/contests'
import { AppError } from '../../platform/http-errors'

export default defineEventHandler(async (event): Promise<ContestsListResponse> => {
  const { container } = event.context
  if (!(await container.settings())['features.contests']) throw new AppError('NOT_FOUND', 'Not found')
  return { items: await container.contests.listPublic() }
})
