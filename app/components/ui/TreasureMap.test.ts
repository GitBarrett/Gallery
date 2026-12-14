import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import TreasureMap from './TreasureMap.vue'

describe('UiTreasureMap (US-81.11)', () => {
  it('US-81.11 names the place beside the X, in the quest style, and in the image label', async () => {
    const wrapper = await mountSuspended(TreasureMap, { props: { landmark: 'Sample place' } })
    expect(wrapper.get('svg').attributes('aria-label')).toContain('Sample place')
    expect(wrapper.get('.quest-word').text()).toContain('Sample place')
  })

  it('US-81.11 still shows the map without a name, with no quest word', async () => {
    const wrapper = await mountSuspended(TreasureMap, { props: { landmark: null } })
    expect(wrapper.get('svg').attributes('aria-label')).toBe('Treasure map')
    expect(wrapper.find('.quest-word').exists()).toBe(false)
  })
})
