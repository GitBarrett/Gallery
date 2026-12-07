import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import SupportForm from './SupportForm.vue'

describe('SupportForm (US-76)', () => {
  it('US-76.1 & US-76.2 shows presets 2/5/10 EUR and refuses < 2 EUR without calling API', async () => {
    const checkoutSpy = vi.fn(() => ({ id: 'd-1', providerRef: 'don_1', checkoutUrl: '/support/thank-you?ref=don_1' }))
    registerEndpoint('/api/donations/checkout', { method: 'POST', handler: checkoutSpy })

    const wrapper = await mountSuspended(SupportForm)
    expect(wrapper.text()).toContain('2 €')
    expect(wrapper.text()).toContain('5 €')
    expect(wrapper.text()).toContain('10 €')

    await wrapper.get('input[type="text"]').setValue('1.5')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.get('[role="alert"]').text()).toBe('Minimum donation is 2 €.')
    expect(checkoutSpy).not.toHaveBeenCalled()
  })
})
