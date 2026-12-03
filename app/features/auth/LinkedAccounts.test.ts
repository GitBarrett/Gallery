import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readBody, setResponseStatus, type H3Event } from 'h3'
import LinkedAccounts from './LinkedAccounts.vue'

let hasPassword = false
let lastMethod = false
let reauthed = false
beforeEach(() => {
  hasPassword = lastMethod = reauthed = false
})

const refuse = (event: H3Event, status: number, code: string, details: object) => {
  setResponseStatus(event, status)
  return { error: { code, message: 'x', details, correlationId: 'c' } }
}
registerEndpoint('/api/me/account', () => ({
  email: 'ash@example.com',
  hasPassword,
  providers: ['google', 'battlenet'],
  notificationPrefs: { likes: true, comments: true, followers: true, contests: true },
}))
registerEndpoint('/api/auth/reauth', {
  method: 'POST',
  handler: async (event) => {
    if ((await readBody(event)).password !== 'a long passphrase')
      return refuse(event, 400, 'VALIDATION_FAILED', { field: 'password', reason: 'wrong' })
    reauthed = true
    return null
  },
})
registerEndpoint('/api/me/oauth/battlenet', {
  method: 'DELETE',
  handler: (event) =>
    hasPassword && !reauthed ? refuse(event, 403, 'FORBIDDEN', { reason: 'reauth_required' }) : null,
})
registerEndpoint('/api/me/oauth/google', {
  method: 'DELETE',
  handler: (event) => {
    if (lastMethod) return refuse(event, 403, 'FORBIDDEN', { reason: 'last_sign_in_method' })
    return refuse(event, 403, 'FORBIDDEN', { reason: 'reauth_required' })
  },
})

async function mounted() {
  const wrapper = await mountSuspended(LinkedAccounts)
  await vi.waitFor(() => expect(wrapper.find('button[aria-label="Unlink Google"]').exists()).toBe(true))
  return wrapper
}

describe('LinkedAccounts', () => {
  it('US-07.4 lists the linked providers and unlinks one', async () => {
    const wrapper = await mounted()
    expect(wrapper.findAll('button')).toHaveLength(2)
    await wrapper.get('button[aria-label="Unlink Battle.net"]').trigger('click')
    await vi.waitFor(() =>
      expect(wrapper.get('[role="status"]').text()).toBe('Battle.net is no longer linked to your account.'),
    )
    expect(wrapper.text()).toContain('Not linked')
  })

  it('US-07.4 explains why the last way to sign in cannot be unlinked', async () => {
    lastMethod = true
    const wrapper = await mounted()
    await wrapper.get('button[aria-label="Unlink Google"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toContain('This is your only way to sign in'))
  })

  it('US-07.7 asks for the password before unlinking, then unlinks', async () => {
    hasPassword = true
    const wrapper = await mounted()
    await wrapper.get('button[aria-label="Unlink Battle.net"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.find('form').exists()).toBe(true))
    expect(wrapper.get('form').attributes('aria-label')).toBe('Unlink Battle.net')
    await wrapper.get('input[type="password"]').setValue('wrong passphrase')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toBe('This is not your password.'))
    await wrapper.get('input[type="password"]').setValue('a long passphrase')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() =>
      expect(wrapper.get('[role="status"]').text()).toBe('Battle.net is no longer linked to your account.'),
    )
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('US-07.7 offers a new pass at a linked provider to an account without password', async () => {
    const wrapper = await mounted()
    await wrapper.get('button[aria-label="Unlink Google"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.findAll('a')).toHaveLength(2))
    expect(wrapper.findAll('a').map((a) => [a.text(), a.attributes('href')])).toEqual([
      ['Confirm with Google', '/auth/google?reauth=linked&locale=en'],
      ['Confirm with Battle.net', '/auth/battlenet?reauth=linked&locale=en'],
    ])
  })
})
