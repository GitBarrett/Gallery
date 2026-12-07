import { z } from '../../../shared/contracts/zod'
import type { ContestWinnerForPhotoResponse } from '../../../shared/contracts/contests'
import { AppError } from '../../platform/http-errors'

const Query = z.strictObject({ photoId: z.uuid() })

export default defineEventHandler(async (event): Promise<ContestWinnerForPhotoResponse> => {
  const { container } = event.context
  if (!(await container.settings())['features.contests']) throw new AppError('NOT_FOUND', 'Not found')
  const { photoId } = Query.parse(getQuery(event))
  return container.contests.winnerForPhoto({ photoId })
})
