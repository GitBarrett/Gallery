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
