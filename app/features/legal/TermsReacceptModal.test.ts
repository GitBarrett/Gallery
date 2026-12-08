import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import TermsReacceptModal from './TermsReacceptModal.vue'

describe('TermsReacceptModal (US-74.3)', () => {
  it('prompts member to accept new Terms version or go to account deletion', async () => {
    const acceptSpy = vi.fn(() => ({ version: '2026-12' }))
    registerEndpoint('/api/me/terms/accept', { method: 'POST', handler: acceptSpy })

    const wrapper = await mountSuspended(TermsReacceptModal, {
      props: { currentTermsVersion: '2026-11', requiredVersion: '2026-12' },
    })
    expect(wrapper.text()).toContain('2026-12')
    expect(wrapper.find('a[href="/settings"]').exists()).toBe(true)

    await wrapper.get('button').trigger('click')
    await vi.waitFor(() => expect(acceptSpy).toHaveBeenCalledTimes(1))
  })
})
