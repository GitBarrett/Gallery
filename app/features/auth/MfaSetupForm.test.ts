// US-55.2: staff TOTP setup screen — QR code, secret text, verify first code, show 10 recovery codes once.
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { setResponseStatus, type H3Event } from 'h3'
import { beforeEach, describe, expect, it } from 'vitest'
import MfaSetupForm from './MfaSetupForm.vue'

const SECRET = 'JBSWY3DPEHPK3PXP'
const URI = `otpauth://totp/LegendaryShots:mod@example.com?secret=${SECRET}&issuer=LegendaryShots`
const RECOVERY = Array.from({ length: 10 }, (_, i) => `recovery-code-${i + 1}`)

let setupHandler: (event: H3Event) => unknown
let verifyHandler: (event: H3Event) => unknown

registerEndpoint('/api/auth/mfa/setup', { method: 'POST', handler: (event) => setupHandler(event) })
registerEndpoint('/api/auth/mfa/verify', { method: 'POST', handler: (event) => verifyHandler(event) })

const refuse = (status: number, code: string, details?: unknown) => (event: H3Event) => {
  setResponseStatus(event, status)
  return { error: { code, message: code, details, correlationId: 'c' } }
}

describe('MfaSetupForm', () => {
  beforeEach(() => {
    setupHandler = () => ({ secret: SECRET, uri: URI })
    verifyHandler = () => ({ recoveryCodes: RECOVERY })
  })

  it('US-55.2 fetches setup on mount and displays the secret text', async () => {
    const wrapper = await mountSuspended(MfaSetupForm)
    await flushPromises()
    expect(wrapper.text()).toContain(SECRET)
  })

  it('US-55.2 renders a QR code element (img or canvas)', async () => {
    const wrapper = await mountSuspended(MfaSetupForm)
    await flushPromises()
    const hasQr = wrapper.find('canvas').exists() || wrapper.find('img[alt]').exists()
    expect(hasQr).toBe(true)
  })

  it('US-55.2 submitting the first TOTP code reveals the 10 recovery codes', async () => {
    const wrapper = await mountSuspended(MfaSetupForm)
    await flushPromises()
    await wrapper.get('input[type="text"]').setValue('123456')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    for (const code of RECOVERY) {
      expect(wrapper.text()).toContain(code)
    }
  })

  it('US-55.2 shows an error when the TOTP code is wrong', async () => {
    verifyHandler = refuse(400, 'VALIDATION_FAILED', { field: 'code', reason: 'wrong' })
    const wrapper = await mountSuspended(MfaSetupForm)
    await flushPromises()
    await wrapper.get('input[type="text"]').setValue('000000')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Invalid code')
  })

  it('US-55.2 shows a throttle message when rate-limited', async () => {
    verifyHandler = refuse(429, 'RATE_LIMITED', { retryAfterSeconds: 60 })
    const wrapper = await mountSuspended(MfaSetupForm)
    await flushPromises()
    await wrapper.get('input[type="text"]').setValue('000000')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Too many attempts')
  })
})
