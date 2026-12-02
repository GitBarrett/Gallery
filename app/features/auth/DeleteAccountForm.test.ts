import { mockNuxtImport, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { readBody, setResponseStatus } from 'h3'
import { describe, expect, it, vi } from 'vitest'
import DeleteAccountForm from './DeleteAccountForm.vue'

const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }))
mockNuxtImport('navigateTo', () => navigate)

let account = { email: 'ash@example.com', hasPassword: true, providers: [] as string[] }
const notifications = { likes: true, comments: true, followers: true, contests: true }
registerEndpoint('/api/me/account', () => ({ ...account, notificationPrefs: notifications }))
const calls: string[] = []
registerEndpoint('/api/auth/reauth', {
  method: 'POST',
  handler: async (event) => {
    calls.push('reauth')
    if ((await readBody(event)).password === 'correct horse') return null
    setResponseStatus(event, 400)
    const details = { field: 'password', reason: 'wrong' }
    return { error: { code: 'VALIDATION_FAILED', message: 'x', details, correlationId: 'c' } }
  },
})
registerEndpoint('/api/me/deletion', {
  method: 'POST',
  handler: () => {
    calls.push('delete')
    return null
  },
})

async function submit(password: string) {
  const wrapper = await mountSuspended(DeleteAccountForm)
  await vi.waitFor(() => expect(wrapper.find('form').exists()).toBe(true))
  await wrapper.get('input[type="password"]').setValue(password)
  await wrapper.get('form').trigger('submit')
  return wrapper
}

describe('DeleteAccountForm', () => {
  it('US-09.1 confirms with the password, deletes, then leaves for the page of the 30 days', async () => {
    calls.length = 0
    await submit('correct horse')
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/cancel-deletion?requested=1'))
    expect(calls).toEqual(['reauth', 'delete'])
  })

  it('US-09.1 refuses a wrong password and deletes nothing', async () => {
    calls.length = 0
    const wrapper = await submit('not it')
    await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toBe('This is not your password.'))
    expect(calls).toEqual(['reauth'])
  })

  it('US-09.1 without a password, confirms with a linked provider by a reauthentication pass', async () => {
    account = { email: null as unknown as string, hasPassword: false, providers: ['battlenet'] }
    const wrapper = await mountSuspended(DeleteAccountForm)
    await vi.waitFor(() => expect(wrapper.find('a').exists()).toBe(true))
    expect(wrapper.get('a').attributes('href')).toBe('/auth/battlenet?reauth=1&locale=en')
    expect(wrapper.get('a').text()).toBe('Confirm with Battle.net')
    expect(wrapper.find('form').exists()).toBe(false)
  })
})
