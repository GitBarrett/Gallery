import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import AdminContests from './AdminContests.vue'

describe('AdminContests (US-40, US-46, T-64a)', () => {
  it('lists contests, creates a draft, and publishes it', async () => {
    const contestId = '0193a000-0000-7000-8000-0000000000c1'
    const draft = {
      id: contestId,
      slug: 'azeroth-autumn',
      titleEn: 'Azeroth Autumn',
      titleFr: 'Automne en Azeroth',
      descriptionEn: 'Best autumn shots',
      descriptionFr: 'Meilleures captures',
      theme: 'Autumn',
      status: 'draft',
      blindVote: false,
      startsAt: '2026-12-10T00:00:00.000Z',
      endsAt: '2026-12-20T00:00:00.000Z',
      entriesCount: 0,
    }
    const createSpy = vi.fn(() => draft)
    const publishSpy = vi.fn(() => ({ ...draft, status: 'scheduled' }))

    registerEndpoint('/api/admin/contests', () => ({ items: [] }))
    registerEndpoint('/api/admin/contests', { method: 'POST', handler: createSpy })
    registerEndpoint(`/api/admin/contests/${contestId}/publish`, { method: 'POST', handler: publishSpy })

    const wrapper = await mountSuspended(AdminContests)
    const inputs = wrapper.findAll('.form .input')
    await inputs[0]!.setValue('azeroth-autumn')
    await inputs[1]!.setValue('Azeroth Autumn')
    await inputs[2]!.setValue('Automne en Azeroth')
    await inputs[3]!.setValue('Autumn')
    await inputs[4]!.setValue('Best autumn shots')
    await inputs[5]!.setValue('Meilleures captures')
    await inputs[6]!.setValue('2026-12-10T00:00')
    await inputs[7]!.setValue('2026-12-20T00:00')
    await wrapper.get('.form').trigger('submit')

    await vi.waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1)
      expect(wrapper.text()).toContain('Azeroth Autumn')
    })

    await wrapper.find('.actions button').trigger('click')
    await vi.waitFor(() => {
      expect(publishSpy).toHaveBeenCalledTimes(1)
      expect(wrapper.get('.card .status').text()).toBe('scheduled')
    })
  })
})
