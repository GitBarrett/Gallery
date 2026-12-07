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

  it('US-05.3 Q122 shows the counters of 10 or more, the legendary one in its colour, none when all are under 10', async () => {
    const stats = { captures: 12, likes: 1234, legendary: 3 }
    const wrapper = await mountSuspended(PublicProfile, { props: { profile: { ...profile, stats }, own: false } })
    expect(wrapper.findAll('.stat').map((s) => s.text())).toEqual(['Captures12', 'Likes received1,234'])
    const legendary = { captures: 40, likes: 900, legendary: 10 }
    const shown = await mountSuspended(PublicProfile, {
      props: { profile: { ...profile, stats: legendary }, own: false },
    })
    expect(shown.get('.stat.legendary').text()).toBe('Legendary captures10')
    const empty = await mountSuspended(PublicProfile, { props: { profile, own: false } })
    expect(empty.find('dl.stats').exists()).toBe(false)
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
})
