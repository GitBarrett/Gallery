import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import { aCapture } from '../../../tests/builders/captures'
import { useEggState } from '../surprises/useEggs'
import SearchEggPanel from './SearchEggPanel.vue'

describe('SearchEggPanel (US-80.3)', () => {
  it('US-80.3 mrglglgl answers with « no results » subtitled « Mrgl mrgl, no captures found »', async () => {
    const wrapper = await mountSuspended(SearchEggPanel, { props: { egg: 'mrgl', query: 'mrglglgl' } })
    expect(wrapper.text()).toContain('Mrgl mrgl, no captures found')
  })

  it('US-80.3 leeroy becomes a LEEEROY button that asks for a random capture', async () => {
    const photos = vi.fn(() => ({
      items: [aCapture({ id: '0193a000-0000-7000-8000-000000000042' })],
      nextCursor: null,
    }))
    registerEndpoint('/api/photos', photos)

    const wrapper = await mountSuspended(SearchEggPanel, { props: { egg: 'leeroy', query: 'leeroy' } })
    expect(wrapper.get('button').text()).toBe('LEEEROY')
    await wrapper.get('button').trigger('click')
    await vi.waitFor(() => expect(photos).toHaveBeenCalled())
  })

  it('US-80.3 /afk puts the tab in AFK mode until the next action', async () => {
    const { afk } = useEggState()
    afk.value = false
    await mountSuspended(SearchEggPanel, { props: { egg: 'afk', query: '/afk' } })
    expect(afk.value).toBe(true)
  })
})
