import { describe, expect, it } from 'vitest'
import { evaluateAchievements, qualityRank } from './achievements'

describe('achievements domain', () => {
  it('evaluates points, progress, quality tiers, and contest podium badges', () => {
    const res = evaluateAchievements({
      capturesCount: 12,
      likesReceived: 30,
      collectionsCount: 1,
      bestQualityRank: qualityRank('epic'),
      badges: new Map([
        ['contest_silver', new Date('2026-12-01T00:00:00Z')],
        ['ninja_looter', new Date('2026-12-02T00:00:00Z')],
      ]),
    })

    const unlockedKeys = new Set(res.items.filter((i) => i.unlocked).map((i) => i.key))
    expect(unlockedKeys).toEqual(
      new Set([
        'first_shot',
        'chronicler',
        'uncommon_eye',
        'epic_eye',
        'crowd_pleaser',
        'curator',
        'contest_podium',
        'ninja_looter',
      ]),
    )
    expect(res.totalPoints).toBe(10 + 25 + 10 + 25 + 10 + 10 + 25 + 10)
    expect(res.unlockedCount).toBe(8)
    expect(res.totalCount).toBe(15)
  })
})
