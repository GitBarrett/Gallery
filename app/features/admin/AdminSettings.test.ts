import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import AdminSettings from './AdminSettings.vue'

describe('AdminSettings (US-56)', () => {
  it('renders feature flags as toggle switches and saves immediately on click', async () => {
    const settings = {
      'quality.thresholds': { uncommon: 3, rare: 15, epic: 50, legendary: 150 },
      'features.achievements': false,
      'features.secrets': true,
    }
    const patchSpy = vi.fn((_event: unknown) => {
      settings['features.achievements'] = true
      return { ok: true }
    })

    registerEndpoint('/api/admin/settings', () => ({ settings }))
    registerEndpoint('/api/admin/settings', { method: 'PATCH', handler: patchSpy })

    const wrapper = await mountSuspended(AdminSettings)
    const switches = wrapper.findAll('button[role="switch"]')
    expect(switches).toHaveLength(2)
    expect(switches[0]!.attributes('aria-checked')).toBe('false')
    expect(switches[1]!.attributes('aria-checked')).toBe('true')

    await switches[0]!.trigger('click')
    await vi.waitFor(() => {
      expect(patchSpy).toHaveBeenCalledTimes(1)
      expect(wrapper.get('[role="status"]').text()).toBeTruthy()
    })
  })
})
