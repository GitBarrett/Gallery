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

  it('US-42.1 ranks each entry as a card with its rank, capture, author and likes', async () => {
    clearNuxtData()
    registerEndpoint('/api/contests/night-capitals', () => ({
      id: 'c-3',
      slug: 'night-capitals',
      titleEn: 'Night Capitals',
      titleFr: 'Capitales de nuit',
      descriptionEn: 'Capitals after dark.',
      descriptionFr: 'Capitales de nuit.',
      theme: 'Night',
      bannerPhotoId: null,
      blindVote: false,
      status: 'open',
      startsAt: '2026-12-01T00:00:00Z',
      endsAt: new Date(Date.now() + (6 * 24 + 14) * 3_600_000 + 60_000).toISOString(),
      extendedOnce: false,
      judgingEndsAt: null,
      closedAt: null,
      cancelledAt: null,
      cancelReason: null,
      entriesCount: 412,
    }))
    registerEndpoint('/api/contests/night-capitals/entries', () => ({
      blindVote: false,
      items: [
        {
          id: 'e-1',
          photoId: '018f0000-0000-7000-8000-000000000001',
          photoRemoved: false,
          title: 'Lanterns of Silvermoon',
          author: { username: 'Aelys' },
          score: 1208,
          rank: 1,
          submittedAt: '2026-12-02T00:00:00Z',
        },
        {
          id: 'e-2',
          photoId: null,
          photoRemoved: true,
          title: null,
          author: { username: 'Thrall' },
          score: 5,
          rank: 2,
          submittedAt: '2026-12-03T00:00:00Z',
        },
      ],
    }))

    const wrapper = await mountSuspended(ContestView, { props: { slug: 'night-capitals' } })
    const cards = wrapper.findAll('.rank-card')
    expect(cards).toHaveLength(2)
    expect(cards[0]!.text()).toContain('1')
    expect(cards[0]!.text()).toContain('Lanterns of Silvermoon')
    expect(cards[0]!.text()).toContain('Aelys')
    expect(cards[0]!.text()).toContain('1208')
    expect(cards[1]!.text()).toContain('capture removed')
  })

  it('US-42.1 shows the days, hours and entries left in the hero', async () => {
    clearNuxtData()
    registerEndpoint('/api/contests/countdown', () => ({
      id: 'c-4',
      slug: 'countdown',
      titleEn: 'Countdown',
      titleFr: 'Compte à rebours',
      descriptionEn: 'Time left.',
      descriptionFr: 'Temps restant.',
      theme: 'Time',
      bannerPhotoId: null,
      blindVote: false,
      status: 'open',
      startsAt: '2026-12-01T00:00:00Z',
      endsAt: new Date(Date.now() + (6 * 24 + 14) * 3_600_000 + 60_000).toISOString(),
      extendedOnce: false,
      judgingEndsAt: null,
      closedAt: null,
      cancelledAt: null,
      cancelReason: null,
      entriesCount: 412,
    }))
    registerEndpoint('/api/contests/countdown/entries', () => ({ blindVote: false, items: [] }))

    const wrapper = await mountSuspended(ContestView, { props: { slug: 'countdown' } })
    const stats = wrapper.findAll('.stat-value').map((node) => node.text())
    expect(stats).toEqual(['6', '14', '412'])
  })

  it('US-42.4 hides every score when the contest uses blind voting', async () => {
    clearNuxtData()
    registerEndpoint('/api/contests/blind-one', () => ({
      id: 'c-5',
      slug: 'blind-one',
      titleEn: 'Blind',
      titleFr: 'Aveugle',
      descriptionEn: 'Hidden scores.',
      descriptionFr: 'Scores cachés.',
      theme: 'Blind',
      bannerPhotoId: null,
      blindVote: true,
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
    registerEndpoint('/api/contests/blind-one/entries', () => ({
      blindVote: true,
      items: [
        {
          id: 'e-3',
          photoId: '018f0000-0000-7000-8000-000000000002',
          photoRemoved: false,
          title: 'Hidden',
          author: { username: 'Nyx' },
          score: null,
          rank: null,
          submittedAt: '2026-12-02T00:00:00Z',
        },
      ],
    }))

    const wrapper = await mountSuspended(ContestView, { props: { slug: 'blind-one' } })
    expect(wrapper.find('.score').exists()).toBe(false)
    expect(wrapper.get('.rank-card').text()).toContain('Hidden')
  })

  it('US-41.1 a member with no capture is told to upload one, linked to the upload page', async () => {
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
      captures: [],
    }))

    const wrapper = await mountSuspended(ContestView, { props: { slug: 'dusk-sail' } })
    await wrapper.get('.quest-actions button').trigger('click')
    expect(wrapper.get('dialog').text()).toContain('You have no capture yet')
    expect(wrapper.findAll('dialog a').map((a) => a.attributes('href'))).toContain('/upload')
  })
})
