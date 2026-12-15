import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import QuestWord from './QuestWord.vue'

describe('UiQuestWord (US-81.8)', () => {
  it('US-81.8 keeps the word as readable text and hides the decorative star from screen readers', async () => {
    const wrapper = await mountSuspended(QuestWord, { slots: { default: () => 'Sample' } })
    expect(wrapper.text()).toContain('Sample')
    expect(wrapper.get('.star').attributes('aria-hidden')).toBe('true')
  })
})
