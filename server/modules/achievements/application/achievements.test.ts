import { describe, expect, it } from 'vitest'
import { getMyAchievements, getUserAchievements } from './achievements'
import type { AchievementsRepository } from './ports'

const repo: AchievementsRepository = {
  findUserIdByUsername: async (username) => (username === 'thrall' ? 'u-1' : null),
  loadFacts: async () => ({
    capturesCount: 1,
    likesReceived: 25,
    collectionsCount: 0,
    bestQualityRank: 4,
    badges: new Map([['supporter', new Date('2026-12-05T00:00:00Z')]]),
  }),
}

describe('achievements application', () => {
  it('returns not_found when features.achievements is disabled', async () => {
    const res = await getMyAchievements({ repo, enabled: async () => false })({ userId: 'u-1' })
    expect(res).toEqual({ ok: false, error: { kind: 'not_found' } })
  })

  it('evaluates member and public user achievements when enabled', async () => {
    const mine = await getMyAchievements({ repo, enabled: async () => true })({ userId: null })
    expect(mine.ok).toBe(true)
    if (mine.ok) expect(mine.value.totalPoints).toBe(0)

    const userRes = await getUserAchievements({ repo, enabled: async () => true })({ username: 'thrall' })
    expect(userRes.ok).toBe(true)
    if (userRes.ok) {
      expect(userRes.value.totalPoints).toBe(10 + 10 + 25 + 50 + 10 + 25)
      expect(userRes.value.unlockedCount).toBe(6)
    }

    const missing = await getUserAchievements({ repo, enabled: async () => true })({ username: 'unknown' })
    expect(missing).toEqual({ ok: false, error: { kind: 'not_found' } })
  })
})
