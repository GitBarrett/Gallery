import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import { readBody } from 'h3'
import { axeViolations } from '../../../tests/axe'
import { aMe } from '../../../tests/builders/accounts'
import FactionForm from './FactionForm.vue'

const sent: unknown[] = []
registerEndpoint('/api/me/account', () => ({
  email: 'ash@example.com',
  hasPassword: true,
  providers: [],
  notificationPrefs: { likes: true, comments: true, followers: true, contests: true },
  faction: null,
}))
registerEndpoint('/api/me', {
  method: 'PATCH',
  handler: async (event) => {
    sent.push(await readBody(event))
    return aMe()
  },
})

describe('FactionForm', () => {
  it('T-57p shows no faction until one is chosen, then saves it at once', async () => {
    const wrapper = await mountSuspended(FactionForm)
    await vi.waitFor(() => expect(wrapper.findAll('input[type="radio"]')).toHaveLength(2))
    const radios = wrapper.findAll<HTMLInputElement>('input')
    expect(radios.map((r) => r.element.checked)).toEqual([false, false])
    expect(wrapper.text()).toContain('Alliance')

    await radios[1]!.setValue(true)
    await vi.waitFor(() => expect(wrapper.get('[role="status"]').text()).toBe('Saved'))
    expect(sent).toEqual([{ faction: 'horde' }])
    expect(await axeViolations(wrapper.element)).toEqual([])
  })
})
