import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { readBody } from 'h3'
import { describe, expect, it, vi } from 'vitest'
import { aProfile } from '../../../tests/builders/accounts'
import PublicProfile from './PublicProfile.vue'

const profile = aProfile({
  bio: '<b>Night elf</b> hunter.',
  socialLinks: [{ platform: 'twitch', label: 'Ash_Barrett', url: 'https://twitch.tv/Ash_Barrett' }],
})

describe('PublicProfile', () => {
  it('US-05.3 shows the username, the bio as text, the membership date and the empty captures', async () => {
    const wrapper = await mountSuspended(PublicProfile, { props: { profile, own: false } })
    expect(wrapper.get('h1').text()).toBe('Ash_Barrett')
    expect(wrapper.find('b').exists()).toBe(false) // user text is never interpreted
    expect(wrapper.text()).toContain('<b>Night elf</b> hunter.')
    expect(wrapper.text()).toContain('Member since November 2026')
    expect(wrapper.text()).toContain('No captures yet')
    expect(wrapper.find('a[href="/settings"]').exists()).toBe(false)
  })

  it('US-82.4 shows the social links under the bio', async () => {
    const wrapper = await mountSuspended(PublicProfile, { props: { profile, own: false } })
    expect(wrapper.get('.about a[href="https://twitch.tv/Ash_Barrett"]').text()).toBe('Ash_Barrett')
  })

  it('US-05.3 shows the avatar of the member, or their initial', async () => {
    const avatarUrl = '/avatar/0193a000-0000-7000-8000-0000000000a1/0193a000-0000-7000-8000-0000000000b2'
    const shown = await mountSuspended(PublicProfile, { props: { profile: { ...profile, avatarUrl }, own: false } })
    expect(shown.get('.identity img').attributes('src')).toBe(`${avatarUrl}/256`)
    const initial = await mountSuspended(PublicProfile, { props: { profile, own: false } })
    expect(initial.get('.identity').text()).toMatch(/^A/)
  })

  it('leads the member from their own profile to the settings', async () => {
    const wrapper = await mountSuspended(PublicProfile, { props: { profile: { ...profile, bio: null }, own: true } })
    expect(wrapper.get('a[href="/settings"]').text()).toBe('Settings')
    expect(wrapper.text()).toContain("You haven't published any capture yet")
    expect(wrapper.get('.empty a[href="/upload"]').text()).toBe('Upload a capture') // 07 § États vides
  })

  it('US-05.5 shows the chosen capture as the banner; its owner removes it, or is told where to choose one', async () => {
    const coverPhotoId = '0193a000-0000-7000-8000-0000000000c1'
    const visitor = await mountSuspended(PublicProfile, {
      props: { profile: { ...profile, coverPhotoId }, own: false },
    })
    expect(visitor.get('.banner img').attributes('src')).toBe(`/img/${coverPhotoId}/1200`)
    expect(visitor.get('.banner img').attributes('alt')).toBe('') // decorative
    expect(visitor.find('.banner button').exists()).toBe(false)
    const removed: unknown[] = []
    registerEndpoint('/api/me', {
      method: 'PATCH',
      handler: async (event) => {
        removed.push((await readBody(event)).coverPhotoId)
        return {}
      },
    })
    const owner = await mountSuspended(PublicProfile, { props: { profile: { ...profile, coverPhotoId }, own: true } })
    await owner.get('.banner button').trigger('click')
    await vi.waitFor(() => expect(owner.find('.banner img').exists()).toBe(false))
    expect(removed).toEqual([null])
    expect(owner.get('.banner .hint').text()).toContain('My captures')
  })

  it('Q122 shows the Liked tab only on the member own profile and switches between Captures and Liked', async () => {
    const visitor = await mountSuspended(PublicProfile, { props: { profile, own: false } })
    expect(visitor.findAll('[role="tab"]')).toHaveLength(0)

    registerEndpoint('/api/me/likes', {
      handler: () => ({
        items: [
          {
            id: '0193a000-0000-7000-8000-0000000000d1',
            title: 'Liked Dawn',
            width: 1920,
            height: 1080,
            author: { username: 'Ysolde' },
            zone: null,
            likes: 12,
            quality: 'uncommon',
            publishedAt: '2026-12-01T12:00:00.000Z',
          },
        ],
        nextCursor: null,
      }),
    })
    const owner = await mountSuspended(PublicProfile, {
      props: { profile: aProfile({ username: 'LikedTester' }), own: true },
    })
    const tabs = owner.findAll('[role="tab"]')
    expect(tabs.map((tab) => tab.text())).toEqual(['Captures', 'Liked'])
    await tabs[1]!.trigger('click')
    expect(owner.text()).toContain('Liked Dawn')
  })

  it('US-33.1 shows Follow/Unfollow button and follower count when features.follows is enabled', async () => {
    clearNuxtData('settings-public')
    clearNuxtData('me')
    registerEndpoint('/api/settings/public', () => ({
      thresholds: { uncommon: 10, rare: 25, epic: 60, legendary: 150 },
      features: {
        follows: true,
        collections: false,
        weeklyDigest: false,
        leaderboard: false,
        contests: false,
        savedSearches: false,
        albums: false,
      },
    }))
    registerEndpoint('/api/me', () => ({
      id: '0193a000-0000-7000-8000-0000000000f1',
      username: 'Follower',
      email: 'f@example.com',
      emailVerified: true,
      role: 'member',
      avatarUrl: null,
      mfaEnabled: false,
      sanctionedUntil: null,
    }))
    registerEndpoint('/api/users/FollowTarget/follow', () => ({ following: false, followers: 10 }))
    const putFollow = vi.fn(() => ({ following: true, followers: 11 }))
    registerEndpoint('/api/users/FollowTarget/follow', { method: 'PUT', handler: putFollow })

    const wrapper = await mountSuspended(PublicProfile, {
      props: { profile: aProfile({ username: 'FollowTarget' }), own: false },
    })
    expect(wrapper.text()).toContain('10 followers')
    const button = wrapper.get('.actions button')
    expect(button.text()).toBe('Follow')
    await button.trigger('click')
    await vi.waitFor(() => expect(button.text()).toBe('Following'))
    expect(putFollow).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('11 followers')
  })
})
