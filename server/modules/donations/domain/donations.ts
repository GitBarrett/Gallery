import { createHmac, timingSafeEqual } from 'node:crypto'

export const MIN_DONATION_CENTS = 200
export const MAX_DONATION_CENTS = 100_000
export const SUPPORTER_BADGE_KEY = 'supporter'

export function isValidDonationAmount(amountCents: number): boolean {
  return Number.isInteger(amountCents) && amountCents >= MIN_DONATION_CENTS && amountCents <= MAX_DONATION_CENTS
}

export function signDonationWebhook(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('hex')
}

export function verifyDonationWebhook(payload: string, signature: string, secret: string): boolean {
  if (!signature) return false
  const expected = signDonationWebhook(payload, secret)
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}
