import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AchievementToast from './AchievementToast.vue'
import { checkNewlyEarnedAchievements, dismissAchievementToast } from './useAchievementBanner'

describe('AchievementToast', () => {
  beforeEach(() => {
    localStorage.clear()
    dismissAchievementToast()
  })

  it('seeds existing achievements silently then pops a WoW-style banner on newly earned achievement', async () => {
    const userId = '0193a000-0000-7000-8000-0000000000u1'
    let unlocked = false

    registerEndpoint('/api/me', () => ({ id: userId, username: 'Thrall', role: 'member' }))
    registerEndpoint('/api/settings/public', () => ({
      qualityThresholds: { uncommon: 3, rare: 15, epic: 50, legendary: 150 },
      features: {
        contests: false,
        follows: false,
        collections: false,
        leaderboard: false,
        ads: false,
        donations: false,
        readonly: false,
        inviteOnly: false,
        achievements: true,
      },
    }))
    registerEndpoint('/api/achievements', () => ({
      totalPoints: unlocked ? 10 : 0,
      unlockedCount: unlocked ? 1 : 0,
      totalCount: 1,
      items: [
        {
          key: 'ninja_looter',
          category: 'feats',
          points: 10,
          unlocked,
          progress: unlocked ? 1 : 0,
          target: 1,
          awardedAt: unlocked ? '2026-12-07T23:00:00.000Z' : null,
        },
      ],
    }))

    const wrapper = await mountSuspended(AchievementToast)
    await checkNewlyEarnedAchievements(userId, true)
    expect(wrapper.find('.achievement-banner').exists()).toBe(false)

    unlocked = true
    await checkNewlyEarnedAchievements(userId, true)
    await vi.waitFor(() => {
      expect(wrapper.get('.achievement-banner').text()).toContain('Achievement Earned')
      expect(wrapper.get('.achievement-banner').text()).toContain('Ninja Looter')
      expect(wrapper.get('.pts').text()).toBe('10')
    })

    await wrapper.get('.achievement-banner').trigger('click')
    expect(wrapper.find('.achievement-banner').exists()).toBe(false)
  })
})
