import { ProfileParams } from '../../../../shared/contracts/auth'
import type { AchievementsResponse } from '../../../../shared/contracts/achievements'
import { orThrow } from '../../../modules/achievements'

export default defineEventHandler(async (event): Promise<AchievementsResponse> => {
  const { container } = event.context
  const { username } = await getValidatedRouterParams(event, ProfileParams.parse)
  return orThrow(await container.achievements.getForUser({ username }))
})
