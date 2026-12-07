import { describe, expect, it } from 'vitest'
import { isValidDonationAmount, signDonationWebhook, verifyDonationWebhook } from './donations'

describe('donations domain (T-68)', () => {
  it('US-76.2 enforces minimum 2 EUR (200 cents)', () => {
    expect(isValidDonationAmount(199)).toBe(false)
    expect(isValidDonationAmount(200)).toBe(true)
    expect(isValidDonationAmount(500)).toBe(true)
  })

  it('US-76.4 verifies HMAC webhook signatures with timing-safe equality', () => {
    const body = '{"providerRef":"ref-1","status":"succeeded"}'
    const sig = signDonationWebhook(body, 'wh-secret')
    expect(verifyDonationWebhook(body, sig, 'wh-secret')).toBe(true)
    expect(verifyDonationWebhook(body, 'bad-sig', 'wh-secret')).toBe(false)
    expect(verifyDonationWebhook(body, sig, 'other-secret')).toBe(false)
  })
})
