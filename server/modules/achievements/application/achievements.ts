import type { AchievementsResponse } from '../../../../shared/contracts/achievements'
import { evaluateAchievements } from '../../../../shared/domain/achievements'
import { err, ok, type Result } from '../../../../shared/domain/result'
import type { AchievementsRepository } from './ports'

export type AchievementsError = { kind: 'not_found' }

const EMPTY_FACTS = {
  capturesCount: 0,
  likesReceived: 0,
  collectionsCount: 0,
  bestQualityRank: 0,
  badges: new Map<string, Date>(),
}

/** Returns full catalogue with current user's progress (or 0 progress for a visitor). */
export const getMyAchievements =
  (deps: { repo: AchievementsRepository; enabled: () => Promise<boolean> }) =>
  async (query: { userId: string | null }): Promise<Result<AchievementsResponse, AchievementsError>> => {
    if (!(await deps.enabled())) return err({ kind: 'not_found' })
    const facts = query.userId ? await deps.repo.loadFacts(query.userId) : EMPTY_FACTS
    return ok(evaluateAchievements(facts))
  }

/** Returns a member's public achievements summary by username. */
export const getUserAchievements =
  (deps: { repo: AchievementsRepository; enabled: () => Promise<boolean> }) =>
  async (query: { username: string }): Promise<Result<AchievementsResponse, AchievementsError>> => {
    if (!(await deps.enabled())) return err({ kind: 'not_found' })
    const userId = await deps.repo.findUserIdByUsername(query.username)
    if (!userId) return err({ kind: 'not_found' })
    const facts = await deps.repo.loadFacts(userId)
    return ok(evaluateAchievements(facts))
  }
