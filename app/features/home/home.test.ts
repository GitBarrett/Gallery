import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import { axeViolations } from '../../../tests/axe'
import { aCapture } from '../../../tests/builders/captures'
import CaptureOfTheWeek from './CaptureOfTheWeek.vue'
import HomeHero from './HomeHero.vue'
import QuestBanner from './QuestBanner.vue'
import RarityTiers from './RarityTiers.vue'
import { useHome } from './useHome'

const HERO = '0193a000-0000-7000-8000-0000000000e1'
const hero = {
  id: HERO,
  title: 'Moonlit Path',
  width: 1920,
  height: 1080,
  focalX: 0.25,
  focalY: null,
  author: { username: 'Lunelame' },
}
registerEndpoint('/api/home', () => ({ hero, week: null, latest: [aCapture()] }))
registerEndpoint('/api/settings/public', () => ({
  qualityThresholds: { uncommon: 3, rare: 15, epic: 50, legendary: 150 },
  features: {
    contests: false,
    follows: false,
    collections: false,
    leaderboard: false,
    ads: false,
    donations: false,
    readonly: false,
    inviteOnly: true,
  },
}))

describe('HomeHero', () => {
  // Static hero (Q99): the same screenshot whatever capture the API gives, or none
  it('US-24.1 shows the fixed hero screenshot, the title, two calls to action and its credit', async () => {
    for (const given of [hero, null]) {
      const section = await mountSuspended(HomeHero, { props: { hero: given } })
      const img = section.get('img')
      expect(img.attributes()).toMatchObject({
        src: '/hero/home-2560.webp',
        fetchpriority: 'high',
        width: '2560',
        height: '1440',
        alt: '',
      })
      expect(img.attributes('srcset')).toBe('/hero/home-1280.webp 1280w, /hero/home-2560.webp 2560w')
      // Phones: the lighter 4:5 crop (US-68.1, T-57k)
      expect(section.get('source').attributes()).toMatchObject({
        media: '(max-width: 720px)',
        srcset: '/hero/home-720.webp',
      })
      expect(section.get('h1').text()).toBe('Azeroth, seen by its players.')
      expect(section.findAll('.actions a').map((a) => [a.text(), a.attributes('href')])).toEqual([
        ['Upload a capture', '/upload'],
        ['Explore the gallery', '/explore'],
      ])
      expect(section.get('.credit').text()).toBe('Background: a screenshot by AshBarrett')
      expect(section.get('.credit a').attributes('href')).toBe('/u/AshBarrett')
      expect(await axeViolations(section.element)).toEqual([])
    }
  })

  // Q123 (D4, D7): particles on an aria-hidden layer, no tagline above the title
  it('US-24.5 draws the fireflies and the moon dust on a decorative layer, with no tagline', async () => {
    const section = await mountSuspended(HomeHero, { props: { hero: null } })
    expect(section.get('.media').attributes('aria-hidden')).toBe('true')
    expect(section.findAll('.firefly')).toHaveLength(8)
    expect(section.findAll('.dust')).toHaveLength(12)
    expect(section.text()).not.toContain('A brand-new engine')
  })
})

describe('CaptureOfTheWeek', () => {
  it('US-70.4 shows the capture chosen and the step that chose it, linked to its page', async () => {
    const capture = aCapture({ likes: 42, quality: 'rare' })
    const week = await mountSuspended(CaptureOfTheWeek, { props: { week: { reason: 'month', capture } } })
    expect(week.get('h2').text()).toBe('Capture of the week')
    expect(week.get('.reason').text()).toBe('Most liked this month')
    expect(week.get('a').attributes('href')).toBe(`/p/${capture.id}`)
    const pick = await mountSuspended(CaptureOfTheWeek, { props: { week: { reason: 'pick', capture } } })
    expect(pick.get('.reason').text()).toBe("Editor's pick")
  })
})

describe('QuestBanner', () => {
  const contest = { title: 'Night Capitals', text: 'One city after dark.', slug: 'night-capitals' }

  it('US-24.3 announces an open contest, only with the contests enabled', async () => {
    const shown = await mountSuspended(QuestBanner, { props: { enabled: true, contest } })
    expect(shown.text()).toContain('New contest: Night Capitals.')
    expect(shown.get('a').attributes('href')).toBe('/contests/night-capitals')
    for (const props of [
      { enabled: false, contest },
      { enabled: true, contest: null },
    ]) {
      const hidden = await mountSuspended(QuestBanner, { props })
      expect(hidden.find('aside').exists(), JSON.stringify(props)).toBe(false)
    }
    const joined = await mountSuspended(QuestBanner, {
      props: { enabled: true, contest: { ...contest, hasEntry: true } },
    })
    expect(joined.get('a').text()).toBe('View entries')
  })
})

describe('RarityTiers', () => {
  it('US-71.1 T-57ah shows the five tiers with the thresholds of the settings, each marked by a shape, linked to the help', async () => {
    const block = await mountSuspended(RarityTiers)
    await vi.waitFor(() => expect(block.text()).toContain('150+ likes'))
    const tiers = block.findAll('li').map((li) => li.text())
    expect(tiers).toEqual([
      '○PoorStarting tier',
      '●Uncommon3+ likes',
      '■Rare15+ likes',
      '★Epic50+ likes',
      '◆Legendary150+ likes',
    ])
    expect(block.get('a').attributes('href')).toBe('/help/quality')
    // Each tier opens the gallery filtered by it; Poor is the unfiltered gallery
    expect(block.findAll('li a').map((a) => a.attributes('href'))).toEqual([
      '/explore',
      '/explore?quality=uncommon',
      '/explore?quality=rare',
      '/explore?quality=epic',
      '/explore?quality=legendary',
    ])
    expect(await axeViolations(block.element)).toEqual([])
  })
})

describe('useHome', () => {
  it('US-24.2 reads the home of the server', async () => {
    const home = await useHome()
    expect(home.value).toMatchObject({ hero: { id: HERO }, week: null, latest: [{ id: aCapture().id }] })
  })
})
