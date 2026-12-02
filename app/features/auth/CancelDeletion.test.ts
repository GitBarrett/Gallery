import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { readBody, setResponseStatus } from 'h3'
import { describe, expect, it, vi } from 'vitest'
import CancelDeletion from './CancelDeletion.vue'

registerEndpoint('/api/auth/deletion/cancel', {
  method: 'POST',
  handler: async (event) => {
    if ((await readBody(event)).token === 'good-token') return null
    setResponseStatus(event, 400)
    const details = { field: 'token', reason: 'expired' }
    return { error: { code: 'VALIDATION_FAILED', message: 'x', details, correlationId: 'c' } }
  },
})

// The route only for its query: navigating the router would drop the fragment of the address
async function open(url: string) {
  window.history.replaceState(null, '', url)
  return url.includes('?') ? mountSuspended(CancelDeletion, { route: url }) : mountSuspended(CancelDeletion)
}

// The tests of the fragment first: a test navigating the router (the query one) rewrites the address after it
describe('CancelDeletion', () => {
  it('US-09.4 cancels the deletion from the token of the fragment, then offers to sign in', async () => {
    const wrapper = await open('/cancel-deletion#good-token')
    await vi.waitFor(() => expect(wrapper.text()).toContain('The deletion is cancelled'))
    expect(window.location.hash).toBe('')
    expect(wrapper.get('a').text()).toBe('Sign in')
  })

  it('US-09.4 explains an expired link', async () => {
    const wrapper = await open('/cancel-deletion#old-token')
    await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toContain('This link has expired'))
  })

  it('US-09.1 after the deletion, says the account waits 30 days and a cancel link was emailed', async () => {
    const wrapper = await open('/cancel-deletion?requested=1')
    expect(wrapper.get('[role="status"]').text()).toContain('Your account will be deleted in 30 days.')
  })
})
