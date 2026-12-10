import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import ContestsHub from './ContestsHub.vue'

describe('ContestsHub', () => {
  it('US-47.2 shows empty state when there are no contests', async () => {
    clearNuxtData('contests-hub')
    registerEndpoint('/api/contests', () => ({ items: [] }))

    const wrapper = await mountSuspended(ContestsHub)
    expect(wrapper.text()).toContain('No contests yet')
  })

  it('US-47.1 shows current, upcoming, and archived contests with their winner', async () => {
    clearNuxtData('contests-hub')
    registerEndpoint('/api/contests', () => ({
      items: [
        {
          id: '0193a000-0000-7000-8000-0000000000c1',
          slug: 'open-quest',
          titleEn: 'Open Quest',
          titleFr: 'Quête ouverte',
          descriptionEn: 'Show us cities after dark.',
          descriptionFr: 'Desc.',
          theme: 'Winter',
          bannerPhotoId: null,
          blindVote: false,
          status: 'open',
          startsAt: '2026-12-01T00:00:00Z',
          endsAt: '2026-12-15T00:00:00Z',
          extendedOnce: false,
          judgingEndsAt: null,
          closedAt: null,
          cancelledAt: null,
          cancelReason: null,
          entriesCount: 12,
          winner: null,
        },
        {
          id: '0193a000-0000-7000-8000-0000000000c2',
          slug: 'past-quest',
          titleEn: 'Past Quest',
          titleFr: 'Ancienne quête',
          descriptionEn: 'Desc.',
          descriptionFr: 'Desc.',
          theme: 'Autumn',
          bannerPhotoId: null,
          blindVote: false,
          status: 'closed',
          startsAt: '2026-11-01T00:00:00Z',
          endsAt: '2026-11-15T00:00:00Z',
          extendedOnce: false,
          judgingEndsAt: null,
          closedAt: '2026-11-17T00:00:00Z',
          cancelledAt: null,
          cancelReason: null,
          entriesCount: 15,
          winner: {
            photoId: '0193a000-0000-7000-8000-0000000000p1',
            title: 'Golden Dawn',
            username: 'Kaelys',
          },
        },
      ],
    }))

    const wrapper = await mountSuspended(ContestsHub)
    expect(wrapper.text()).toContain('Active quest')
    expect(wrapper.text()).toContain('Open Quest')
    expect(wrapper.text()).toContain('Show us cities after dark.')
    expect(wrapper.text()).toContain('Past contests')
    expect(wrapper.text()).toContain('Winner: Golden Dawn by Kaelys')
  })
})
