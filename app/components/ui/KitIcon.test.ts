import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import { axeViolations } from '../../../tests/axe'
import KitIcon from './KitIcon.vue'

const NAMES = [
  'explore',
  'upload',
  'like',
  'comment',
  'share',
  'download',
  'collections',
  'contests',
  'leaderboard',
  'notifications',
  'profile',
  'report',
  'settings',
  'bug-report',
  'search',
  'game-version',
] as const

describe('KitIcon', () => {
  // WoW identity kit § 1: the sixteen framed icons of the action bar, each one labelled and drawn in place
  it('WoW identity kit § 1 draws each of the sixteen icons of the kit with its label', async () => {
    for (const name of NAMES) {
      const icon = await mountSuspended(KitIcon, { props: { name, label: name } })
      expect(icon.get('[role="img"]').attributes('aria-label')).toBe(name)
      expect(icon.find('svg path, svg circle, svg ellipse').exists(), name).toBe(true)
    }
    expect(
      await axeViolations((await mountSuspended(KitIcon, { props: { name: 'like', label: 'Like' } })).element),
    ).toEqual([])
  })
})
