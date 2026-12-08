import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import DataExportButton from './DataExportButton.vue'

describe('DataExportButton (US-06, T-65)', () => {
  it('requests a GDPR data export and displays status confirmation', async () => {
    const spy = vi.fn(() => ({ id: '0193a000-0000-7000-8000-0000000000e1', status: 'ready' }))
    registerEndpoint('/api/me/export', { method: 'POST', handler: spy })

    const wrapper = await mountSuspended(DataExportButton)
    await wrapper.get('button').trigger('click')

    await vi.waitFor(() => {
      expect(spy).toHaveBeenCalledTimes(1)
      expect(wrapper.get('[role="status"]').text()).toBeTruthy()
    })
  })
})
