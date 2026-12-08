import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import AdSlot from './AdSlot.vue'

describe('AdSlot (US-73)', () => {
  it('renders nothing when features.ads is disabled', async () => {
    clearNuxtData('settings-public')
    registerEndpoint('/api/settings/public', () => ({
      qualityThresholds: { uncommon: 10, rare: 25, epic: 60, legendary: 150 },
      features: {
        contests: false,
        follows: false,
        collections: false,
        leaderboard: false,
        ads: false,
        donations: false,
        readonly: false,
        inviteOnly: false,
      },
    }))
    const wrapper = await mountSuspended(AdSlot, { props: { placement: 'footer' } })
    expect(wrapper.find('.ad-slot').exists()).toBe(false)
  })

  it('US-73.2 & US-73.5 renders Advertisement label and non-personalized attribute when ads enabled and consent refused', async () => {
    clearNuxtData('settings-public')
    registerEndpoint('/api/settings/public', () => ({
      qualityThresholds: { uncommon: 10, rare: 25, epic: 60, legendary: 150 },
      features: {
        contests: false,
        follows: false,
        collections: false,
        leaderboard: false,
        ads: true,
        donations: false,
        readonly: false,
        inviteOnly: false,
      },
    }))
    const wrapper = await mountSuspended(AdSlot, { props: { placement: 'grid' } })
    await vi.waitFor(() => expect(wrapper.find('.ad-slot').exists()).toBe(true))
    const slot = wrapper.get('.ad-slot')
    expect(slot.attributes('data-npa')).toBe('1')
    expect(wrapper.text()).toContain('Advertisement')
  })

  it('US-73.3 collapses completely when unfilled', async () => {
    clearNuxtData('settings-public')
    registerEndpoint('/api/settings/public', () => ({
      qualityThresholds: { uncommon: 10, rare: 25, epic: 60, legendary: 150 },
      features: {
        contests: false,
        follows: false,
        collections: false,
        leaderboard: false,
        ads: true,
        donations: false,
        readonly: false,
        inviteOnly: false,
      },
    }))
    const wrapper = await mountSuspended(AdSlot, { props: { placement: 'footer', filled: false } })
    expect(wrapper.find('.ad-slot').exists()).toBe(false)
  })
})
