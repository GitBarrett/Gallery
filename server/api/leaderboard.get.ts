import { LeaderboardQuery, type LeaderboardResponse } from '../../shared/contracts/leaderboard'
import { AppError } from '../platform/http-errors'

export default defineEventHandler(async (event): Promise<LeaderboardResponse> => {
  const { container } = event.context
  if (!(await container.settings())['features.leaderboard']) throw new AppError('NOT_FOUND', 'Not found')
  const query = LeaderboardQuery.parse(getQuery(event))
  return container.gallery.leaderboard({ ...query, viewerId: event.context.actor?.id ?? null })
})
