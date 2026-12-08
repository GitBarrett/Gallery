import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import AdminSecrets from './AdminSecrets.vue'

describe('AdminSecrets (US-81.6, T-74)', () => {
  it('lists quests and creates a new secret quest', async () => {
    const createSpy = vi.fn(() => ({
      id: '0193a000-0000-7000-8000-0000000000q1',
      slug: 'the-lost-shot',
      titleEn: 'The Lost Shot',
      titleFr: 'La Capture Perdue',
      badgeKey: 'secret_keeper',
      status: 'draft',
      stepsCount: 0,
    }))
    registerEndpoint('/api/admin/secrets', () => ({ items: [] }))
    registerEndpoint('/api/admin/secrets', { method: 'POST', handler: createSpy })

    const wrapper = await mountSuspended(AdminSecrets)
    const inputs = wrapper.findAll('.form input')
    await inputs[0]!.setValue('the-lost-shot')
    await inputs[1]!.setValue('The Lost Shot')
    await inputs[2]!.setValue('La Capture Perdue')
    await wrapper.get('.form').trigger('submit')

    await vi.waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1)
      expect(wrapper.text()).toContain('The Lost Shot')
    })
  })
})
