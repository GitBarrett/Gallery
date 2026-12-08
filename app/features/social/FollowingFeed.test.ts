import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import { aCapture } from '../../../tests/builders/captures'
import FollowingFeed from './FollowingFeed.vue'

describe('FollowingFeed', () => {
  it('US-33.1 shows captures from followed photographers', async () => {
    registerEndpoint('/api/feed', () => ({
      items: [aCapture({ title: 'Sunrise over Nagrand', author: { username: 'Kaelen' } })],
      nextCursor: null,
      suggestions: [],
    }))

    const wrapper = await mountSuspended(FollowingFeed)
    expect(wrapper.text()).toContain('Sunrise over Nagrand')
    expect(wrapper.text()).toContain('Kaelen')
    expect(wrapper.find('.suggestions').exists()).toBe(false)
  })

  it('US-33.3 shows 6 suggested photographers when the feed is empty and lets the member follow one', async () => {
    clearNuxtData('following-feed')
    const putFollow = vi.fn(() => ({ following: true, followers: 12 }))
    registerEndpoint('/api/feed', () => ({
      items: [],
      nextCursor: null,
      suggestions: [
        { username: 'Jaina', avatarUrl: null, capturesCount: 15 },
        { username: 'Thrall', avatarUrl: null, capturesCount: 9 },
        { username: 'Sylvanas', avatarUrl: null, capturesCount: 8 },
        { username: 'Anduin', avatarUrl: null, capturesCount: 7 },
        { username: 'Velen', avatarUrl: null, capturesCount: 6 },
        { username: 'Alleria', avatarUrl: null, capturesCount: 5 },
      ],
    }))
    registerEndpoint('/api/users/Jaina/follow', { method: 'PUT', handler: putFollow })

    const wrapper = await mountSuspended(FollowingFeed)
    expect(wrapper.text()).toContain('Your following feed is empty')
    const items = wrapper.findAll('.suggestions .suggestion')
    expect(items).toHaveLength(6)
    expect(items[0]?.text()).toContain('Jaina')

    await items[0]!.get('button').trigger('click')
    await vi.waitFor(() => expect(items[0]!.get('button').text()).toBe('Following'))
    expect(putFollow).toHaveBeenCalledTimes(1)
  })
})
