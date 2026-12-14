import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import MyCollectionsView from './MyCollectionsView.vue'

const member = {
  id: 'u-1',
  username: 'Kaelys',
  email: 'k@example.com',
  emailVerified: true,
  role: 'user',
  avatarUrl: null,
  mfaEnabled: false,
  sanctionedUntil: null,
}

describe('MyCollectionsView', () => {
  it('US-34 a member sees each of their collections with its capture count and link', async () => {
    clearNuxtData()
    registerEndpoint('/api/me', () => member)
    registerEndpoint('/api/collections', () => ({
      items: [
        {
          id: '0193a000-0000-7000-8000-000000000001',
          name: 'Pandaria sunsets',
          description: null,
          isPublic: true,
          photoCount: 3,
          coverPhotoId: null,
          createdAt: '2026-12-01T00:00:00Z',
        },
      ],
    }))

    const wrapper = await mountSuspended(MyCollectionsView)
    expect(wrapper.text()).toContain('Pandaria sunsets')
    expect(wrapper.text()).toContain('3 captures')
    expect(wrapper.get('a[href="/collections/0193a000-0000-7000-8000-000000000001"]').text()).toContain(
      'Pandaria sunsets',
    )
  })

  it('US-34 a visitor is asked to sign in instead of a list', async () => {
    clearNuxtData()
    registerEndpoint('/api/me', () => null)

    const wrapper = await mountSuspended(MyCollectionsView)
    expect(wrapper.get('a[href="/signin"]').text()).toContain('Sign in to see your collections')
    expect(wrapper.find('.list').exists()).toBe(false)
  })
})
