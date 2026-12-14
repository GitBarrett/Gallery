import { describe, expect, it } from 'vitest'
import { claimKonami, type BadgesRepository } from './badges'

describe('badges (US-80.8)', () => {
  it('US-80.8 claimKonami awards the konami badge once for the user', async () => {
    const awarded: Array<[string, string]> = []
    const repo: BadgesRepository = {
      awardOnce: async (userId, badgeKey) => {
        awarded.push([userId, badgeKey])
      },
    }

    const result = await claimKonami({ repo })({ userId: 'u-1' })
    expect(result).toEqual({ badge: 'konami' })
    expect(awarded).toEqual([['u-1', 'konami']])
  })
})
