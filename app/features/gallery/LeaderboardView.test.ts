import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import { aCapture } from '../../../tests/builders/captures'
import LeaderboardView from './LeaderboardView.vue'

describe('LeaderboardView', () => {
  it('US-22.1, US-22.2, US-22.3 shows podium + 4-10, expands 11-50, shows Browse all and Your best', async () => {
    clearNuxtData('leaderboard')
    registerEndpoint('/api/game-versions', () => ({ items: [{ slug: 'retail', nameEn: 'Retail', nameFr: 'Retail' }] }))
    registerEndpoint('/api/leaderboard', () => ({
      requestedPeriod: 'week',
      effectivePeriod: 'week',
      version: 'all',
      totalInPeriod: 75,
      items: Array.from({ length: 15 }, (_, i) => ({
        ...aCapture({
          id: `0193a000-0000-7000-8000-0000000000${String(i + 1).padStart(2, '0')}`,
          title: `Shot ${i + 1}`,
        }),
        rank: i + 1,
      })),
      yourBest: {
        photoId: '0193a000-0000-7000-8000-00000000000c',
        title: 'My Shot',
        rank: 65,
        likes: 12,
        nextMilestone: { targetRank: 50, positionsAway: 15 },
      },
    }))

    const wrapper = await mountSuspended(LeaderboardView)
    expect(wrapper.findAll('.podium-card')).toHaveLength(3)
    expect(wrapper.findAll('.row')).toHaveLength(7) // ranks 4..10
    expect(wrapper.text()).toContain('Your best: #65 — My Shot')
    expect(wrapper.text()).toContain('15 positions away from #50')
    expect(wrapper.text()).toContain('Browse all 75 by likes')

    await wrapper.get('.footer-actions button').trigger('click')
    expect(wrapper.findAll('.row')).toHaveLength(12) // ranks 4..15
  })

  it('US-22.1 the podium places first in the centre and shows a thumbnail on every podium card and row', async () => {
    clearNuxtData('leaderboard')
    registerEndpoint('/api/game-versions', () => ({ items: [] }))
    registerEndpoint('/api/leaderboard', () => ({
      requestedPeriod: 'week',
      effectivePeriod: 'week',
      version: 'all',
      totalInPeriod: 12,
      items: Array.from({ length: 10 }, (_, i) => ({
        ...aCapture({
          id: `0193a000-0000-7000-8000-0000000000${String(i + 1).padStart(2, '0')}`,
          title: `Shot ${i + 1}`,
        }),
        rank: i + 1,
      })),
      yourBest: null,
    }))

    const wrapper = await mountSuspended(LeaderboardView)
    expect(wrapper.get('.podium-card.place-1').text()).toContain('#1')
    expect(wrapper.findAll('.podium-card img')).toHaveLength(3)
    expect(wrapper.findAll('.row img')).toHaveLength(7)
  })

  it('US-70.3 shows progress gauge and Upload CTA when totalInPeriod < 10', async () => {
    clearNuxtData('leaderboard')
    registerEndpoint('/api/game-versions', () => ({ items: [] }))
    registerEndpoint('/api/leaderboard', () => ({
      requestedPeriod: 'week',
      effectivePeriod: 'all',
      version: 'all',
      totalInPeriod: 4,
      items: [{ ...aCapture({ title: 'First Shot' }), rank: 1 }],
      yourBest: null,
    }))

    const wrapper = await mountSuspended(LeaderboardView)
    expect(wrapper.text()).toContain('4 of 10 captures')
    expect(wrapper.find('progress').exists()).toBe(true)
    expect(wrapper.get('.low-count a[href="/upload"]').text()).toBe('Upload a capture')
  })
})
