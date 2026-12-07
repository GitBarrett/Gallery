import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import AchievementsView from './AchievementsView.vue'

describe('AchievementsView', () => {
  it('displays total points and filters achievements by category', async () => {
    registerEndpoint('/api/achievements', () => ({
      totalPoints: 35,
      unlockedCount: 2,
      totalCount: 3,
      items: [
        {
          key: 'first_shot',
          category: 'exploration',
          points: 10,
          unlocked: true,
          progress: 1,
          target: 1,
          awardedAt: null,
        },
        {
          key: 'supporter',
          category: 'feats',
          points: 25,
          unlocked: true,
          progress: 1,
          target: 1,
          awardedAt: '2026-12-01T00:00:00.000Z',
        },
        {
          key: 'curator',
          category: 'social',
          points: 10,
          unlocked: false,
          progress: 0,
          target: 1,
          awardedAt: null,
        },
      ],
    }))

    const wrapper = await mountSuspended(AchievementsView)

    expect(wrapper.get('.points-value').text()).toBe('35')
    expect(wrapper.findAll('.card')).toHaveLength(3)

    const featsTab = wrapper.findAll('.tab').find((b) => b.text().includes('Feats'))
    await featsTab!.trigger('click')
    expect(wrapper.findAll('.card')).toHaveLength(1)
    expect(wrapper.get('.card-title').text()).toBe('Patron of Azeroth')
  })
})
