import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import CollectionsHub from './CollectionsHub.vue'

describe('CollectionsHub', () => {
  it('shows a sign-in link for visitors', async () => {
    clearNuxtData()
    registerEndpoint('/api/me', () => null)
    const wrapper = await mountSuspended(CollectionsHub)
    expect(wrapper.get('a').attributes('href')).toBe('/signin?redirect=%2Fcollections')
  })

  it('lists member collections and creates a new one', async () => {
    clearNuxtData()
    const created = {
      id: '0193a000-0000-7000-8000-0000000000c2',
      name: 'Pandaria Nights',
      description: null,
      isPublic: true,
      photoCount: 0,
      createdAt: '2026-12-23T00:00:00.000Z',
    }
    const postSpy = vi.fn(() => created)
    registerEndpoint('/api/me', () => ({ id: 'u-1', username: 'Ash', role: 'user' }))
    registerEndpoint('/api/collections', () => ({
      items: [{ ...created, id: '0193a000-0000-7000-8000-0000000000c1', name: 'Duskwood', photoCount: 3 }],
    }))
    registerEndpoint('/api/collections', { method: 'POST', handler: postSpy })

    const wrapper = await mountSuspended(CollectionsHub)
    expect(wrapper.text()).toContain('Duskwood')

    await wrapper.find('.create-form input').setValue('Pandaria Nights')
    await wrapper.get('.create-form').trigger('submit')
    await vi.waitFor(() => {
      expect(postSpy).toHaveBeenCalledTimes(1)
      expect(wrapper.text()).toContain('Pandaria Nights')
    })
  })
})
