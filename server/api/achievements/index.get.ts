import type { AchievementsResponse } from '../../../shared/contracts/achievements'
import { orThrow } from '../../modules/achievements'

export default defineEventHandler(async (event): Promise<AchievementsResponse> => {
  const { container, actor } = event.context
  return orThrow(await container.achievements.getMine({ userId: actor?.id ?? null }))
})
