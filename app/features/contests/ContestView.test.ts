import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import ContestView from './ContestView.vue'

describe('ContestView', () => {
  it('US-41.1 & US-41.3 disables Accept quest with reason when member is ineligible and shows capture reasons when eligible', async () => {
    clearNuxtData()
    registerEndpoint('/api/me', () => ({
      id: 'u-1',
      username: 'Kaelys',
      email: 'k@example.com',
      emailVerified: true,
      role: 'user',
      avatarUrl: null,
      mfaEnabled: false,
      sanctionedUntil: null,
    }))
    registerEndpoint('/api/contests/winter-veil', () => ({
      id: 'c-1',
      slug: 'winter-veil',
      titleEn: 'Winter Veil',
      titleFr: 'Voile d’hiver',
      descriptionEn: 'Snowy scenes.',
      descriptionFr: 'Scènes enneigées.',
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
      entriesCount: 1,
    }))
    registerEndpoint('/api/contests/winter-veil/entries', () => ({
      blindVote: false,
      items: [
        {
          id: 'e-1',
          photoId: null,
          photoRemoved: true,
          title: null,
          author: { username: 'Thrall' },
          score: 5,
          rank: 1,
          submittedAt: '2026-12-02T00:00:00Z',
        },
      ],
    }))
    registerEndpoint('/api/contests/winter-veil/eligibility', () => ({
      memberEligible: false,
      memberReason: 'account_too_new',
      hasActiveEntry: false,
      captures: [{ id: 'p-1', title: 'Snowfall', eligible: false, reason: 'zone' }],
    }))

    const wrapper = await mountSuspended(ContestView, { props: { slug: 'winter-veil' } })
    expect(wrapper.get('.quest-actions button').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('Your account must be at least 7 days old')
    expect(wrapper.text()).toContain('capture removed')
  })

  it('US-46.2 shows Cancelled banner and hides entries/button for cancelled contest', async () => {
    clearNuxtData()
    registerEndpoint('/api/contests/cancelled-one', () => ({
      id: 'c-2',
      slug: 'cancelled-one',
      titleEn: 'Old Contest',
      titleFr: 'Ancien concours',
      descriptionEn: 'Closed early.',
      descriptionFr: 'Fermé.',
      theme: 'Autumn',
      bannerPhotoId: null,
      blindVote: false,
      status: 'cancelled',
      startsAt: '2026-12-01T00:00:00Z',
      endsAt: '2026-12-15T00:00:00Z',
      extendedOnce: false,
      judgingEndsAt: null,
      closedAt: null,
      cancelledAt: '2026-12-03T00:00:00Z',
      cancelReason: 'Technical issue',
      entriesCount: 0,
    }))
    registerEndpoint('/api/contests/cancelled-one/entries', () => ({ blindVote: false, items: [] }))
    HTMLDialogElement.prototype.showModal = vi.fn()

    const wrapper = await mountSuspended(ContestView, { props: { slug: 'cancelled-one' } })
    expect(wrapper.text()).toContain('Cancelled')
    expect(wrapper.text()).toContain('Technical issue')
    expect(wrapper.find('.quest-actions').exists()).toBe(false)
    expect(wrapper.find('.entries').exists()).toBe(false)
  })

  it('US-41.1 sends an eligible member directly to the upload page when accepting the quest', async () => {
    clearNuxtData()
    registerEndpoint('/api/me', () => ({
      id: 'u-2',
      username: 'Lunelame',
      email: 'l@example.com',
      emailVerified: true,
      role: 'user',
      avatarUrl: null,
      mfaEnabled: false,
      sanctionedUntil: null,
    }))
    registerEndpoint('/api/contests/dusk-sail', () => ({
      id: 'c-2',
      slug: 'dusk-sail',
      titleEn: 'Dusk Sail',
      titleFr: 'Voile du soir',
      descriptionEn: 'Ships at dusk.',
      descriptionFr: 'Navires au crépuscule.',
      theme: 'Sea',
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
      entriesCount: 0,
    }))
    registerEndpoint('/api/contests/dusk-sail/entries', () => ({ blindVote: false, items: [] }))
    registerEndpoint('/api/contests/dusk-sail/eligibility', () => ({
      memberEligible: true,
      memberReason: null,
      hasActiveEntry: false,
      captures: [{ id: 'p-1', title: 'Existing Shot', eligible: true, reason: null }],
    }))

    const wrapper = await mountSuspended(ContestView, { props: { slug: 'dusk-sail' } })
    const acceptLink = wrapper.get('.quest-actions a')
    expect(acceptLink.attributes('href')).toBe('/upload?contest=dusk-sail')
    expect(wrapper.find('dialog').exists()).toBe(false)
  })
})
