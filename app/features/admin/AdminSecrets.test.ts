import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { readBody, setResponseStatus } from 'h3'
import { describe, expect, it, vi } from 'vitest'
import AdminSecrets from './AdminSecrets.vue'

const QUEST_ID = '0193a000-0000-7000-8000-0000000000q1'
const QUEST = {
  id: QUEST_ID,
  slug: 'test-quest',
  titleEn: 'Test quest',
  titleFr: 'Quête test',
  badgeKey: 'secret_keeper',
  status: 'draft',
  stepsCount: 0,
  introEn: null,
  introFr: null,
  objectNameEn: null,
  objectNameFr: null,
}

describe('AdminSecrets (US-81.6, T-74)', () => {
  it('lists quests and creates a new secret quest', async () => {
    const createSpy = vi.fn(() => ({ ...QUEST, titleEn: 'The Lost Shot', titleFr: 'La Capture Perdue' }))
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

  it('US-81.6 saves the intros and loot names of a quest, empty ones as null', async () => {
    const textsBodies: unknown[] = []
    registerEndpoint('/api/admin/secrets', () => ({ items: [QUEST] }))
    registerEndpoint(`/api/admin/secrets/${QUEST_ID}/texts`, {
      method: 'POST',
      handler: async (event) => {
        textsBodies.push(await readBody(event))
        return { ...QUEST, introEn: 'Sample intro' }
      },
    })

    const wrapper = await mountSuspended(AdminSecrets)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Test quest'))
    await wrapper.findAll('.step-form')[1]!.find('textarea').setValue('Sample intro')
    await wrapper.findAll('.step-form')[1]!.trigger('submit')

    await vi.waitFor(() => {
      expect(textsBodies).toEqual([{ introEn: 'Sample intro', introFr: null, objectNameEn: null, objectNameFr: null }])
      expect(wrapper.text()).toContain('Texts saved.')
    })
  })

  it('US-81.11 saves the place of the 404 treasure map as a setting', async () => {
    const patches: unknown[] = []
    registerEndpoint('/api/admin/secrets', () => ({ items: [] }))
    registerEndpoint('/api/admin/settings', {
      method: 'PATCH',
      handler: async (event) => {
        patches.push(await readBody(event))
        setResponseStatus(event, 204)
        return null
      },
    })

    const wrapper = await mountSuspended(AdminSecrets)
    await wrapper.findAll('.form')[1]!.find('input').setValue('Sample place')
    await wrapper.findAll('.form')[1]!.trigger('submit')

    await vi.waitFor(() => {
      expect(patches).toEqual([{ key: 'secrets.landmark', value: 'Sample place' }])
      expect(wrapper.text()).toContain('Place saved.')
    })
  })
})
