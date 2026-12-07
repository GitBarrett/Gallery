import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import DonationHistory from './DonationHistory.vue'

describe('DonationHistory (US-78)', () => {
  it('US-78.2 hides section when user has never donated', async () => {
    clearNuxtData('my-donations')
    registerEndpoint('/api/me/donations', () => ({ items: [] }))
    const wrapper = await mountSuspended(DonationHistory)
    expect(wrapper.find('.history').exists()).toBe(false)
  })

  it('US-78.1 shows donations for signed-in donor', async () => {
    clearNuxtData('my-donations')
    registerEndpoint('/api/me/donations', () => ({
      items: [
        {
          id: '0193a000-0000-7000-8000-0000000000d1',
          amountCents: 500,
          currency: 'EUR',
          status: 'succeeded',
          badgeOptIn: true,
          createdAt: '2026-12-01T10:00:00Z',
          confirmedAt: '2026-12-01T10:01:00Z',
        },
      ],
    }))
    const wrapper = await mountSuspended(DonationHistory)
    expect(wrapper.find('.history').exists()).toBe(true)
    expect(wrapper.text()).toContain('5.00 EUR')
  })
})
