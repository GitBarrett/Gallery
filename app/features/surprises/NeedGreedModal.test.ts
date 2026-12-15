import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import NeedGreedModal from './NeedGreedModal.vue'

describe('NeedGreedModal (US-80.1-80.2, T-72)', () => {
  it('claims Ninja Looter badge on Need for signed-in member and emits close on Pass', async () => {
    const claimSpy = vi.fn(() => ({ awarded: true }))
    registerEndpoint('/api/me', () => ({
      id: '0193a000-0000-7000-8000-0000000000u1',
      username: 'Thrall',
      role: 'member',
    }))
    registerEndpoint('/api/me/badges/ninja-looter', { method: 'POST', handler: claimSpy })

    const wrapper = await mountSuspended(NeedGreedModal, { props: { open: true } })
    const buttons = wrapper.findAll('.actions button')
    await buttons[0]!.trigger('click')

    await vi.waitFor(() => {
      expect(claimSpy).toHaveBeenCalledTimes(1)
      expect(wrapper.get('.won').text()).toBeTruthy()
    })

    await buttons[2]!.trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})

describe('NeedGreedModal loot name (US-80.1, US-81.8, T-74d)', () => {
  it('US-80.1 names the loot after the active quest, as a quest word', async () => {
    clearNuxtData('secrets:active') // the active quest is cached per app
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
        secrets: true,
      },
    }))
    registerEndpoint('/api/secrets/active', () => ({
      quest: {
        slug: 'test-quest',
        titleEn: 'Test quest',
        titleFr: 'Quête test',
        introEn: null,
        introFr: null,
        objectNameEn: 'Sample Object',
        objectNameFr: 'Objet factice',
      },
    }))
    registerEndpoint('/api/me', () => ({
      id: '0193a000-0000-7000-8000-0000000000u1',
      username: 'Thrall',
      role: 'member',
    }))
    registerEndpoint('/api/me/badges/ninja-looter', { method: 'POST', handler: () => ({ awarded: false }) })

    const wrapper = await mountSuspended(NeedGreedModal, { props: { open: true } })
    await wrapper.findAll('.actions button')[0]!.trigger('click')

    await vi.waitFor(() => {
      expect(wrapper.get('.won').text()).toBe('You won: ✦ Sample Object')
      expect(wrapper.find('.won .quest-word').exists()).toBe(true)
    })
  })
})
