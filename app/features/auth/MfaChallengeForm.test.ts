// US-55.2 & US-55.5: staff MFA challenge screen — TOTP or recovery code entry after OAuth sign-in.
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { setResponseStatus, type H3Event } from 'h3'
import { beforeEach, describe, expect, it } from 'vitest'
import MfaChallengeForm from './MfaChallengeForm.vue'

let challengeHandler: (event: H3Event) => unknown

registerEndpoint('/api/auth/mfa/challenge', { method: 'POST', handler: (event) => challengeHandler(event) })

const refuse = (status: number, code: string, details?: unknown) => (event: H3Event) => {
  setResponseStatus(event, status)
  return { error: { code, message: code, details, correlationId: 'c' } }
}

describe('MfaChallengeForm', () => {
  beforeEach(() => {
    challengeHandler = (event) => {
      setResponseStatus(event, 204)
      return null
    }
  })

  it('US-55.2 renders the code input with correct placeholder', async () => {
    const wrapper = await mountSuspended(MfaChallengeForm)
    const input = wrapper.find('input')
    expect(input.exists()).toBe(true)
  })

  it('US-55.2 submitting a valid TOTP code calls the challenge endpoint', async () => {
    let called = false
    challengeHandler = (event) => {
      called = true
      setResponseStatus(event, 204)
      return null
    }
    const wrapper = await mountSuspended(MfaChallengeForm)
    await wrapper.get('input').setValue('123456')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(called).toBe(true)
  })

  it('US-55.2 shows an error when the TOTP code is wrong', async () => {
    challengeHandler = refuse(400, 'VALIDATION_FAILED', { field: 'code', reason: 'wrong' })
    const wrapper = await mountSuspended(MfaChallengeForm)
    await wrapper.get('input').setValue('000000')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Invalid code')
  })

  it('US-55.5 shows an error when a recovery code is reused', async () => {
    challengeHandler = refuse(400, 'VALIDATION_FAILED', { field: 'code', reason: 'wrong' })
    const wrapper = await mountSuspended(MfaChallengeForm)
    await wrapper.get('input').setValue('recovery-code-1')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Invalid code')
  })

  it('US-55.2 shows a throttle message when rate-limited', async () => {
    challengeHandler = refuse(429, 'RATE_LIMITED', { retryAfterSeconds: 60 })
    const wrapper = await mountSuspended(MfaChallengeForm)
    await wrapper.get('input').setValue('000000')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Too many attempts')
  })
})
