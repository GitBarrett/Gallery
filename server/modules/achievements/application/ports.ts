import type { AchievementFacts } from '../../../../shared/domain/achievements'

export interface AchievementsRepository {
  findUserIdByUsername(username: string): Promise<string | null>
  loadFacts(userId: string): Promise<AchievementFacts>
}
