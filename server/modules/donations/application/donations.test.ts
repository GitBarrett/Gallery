import { describe, expect, it, vi } from 'vitest'
import { signDonationWebhook } from '../domain/donations'
import { handleDonationWebhook } from './donations'
import type { DonationsRepository, StoredDonation } from './ports'

describe('donations application (T-68, T-69)', () => {
  it('US-76.4, US-77.1, US-77.3 processes webhook idempotently, awards Supporter badge, and sends receipt', async () => {
    let donation: StoredDonation = {
      id: 'd-1',
      providerRef: 'don_1',
      userId: 'u-1',
      donorEmail: 'donor@example.com',
      amountCents: 500,
      currency: 'EUR',
      status: 'pending',
      badgeOptIn: true,
      createdAt: new Date('2026-12-07T10:00:00Z'),
      confirmedAt: null,
    }
    const awardSupporterBadge = vi.fn(async () => {})
    const send = vi.fn(async () => {})
    const repo: DonationsRepository = {
      createPending: async () => donation,
      findByProviderRef: async () => donation,
      finalize: async (_ref, status, _email, at) => {
        if (donation.status !== 'pending') return null
        donation = { ...donation, status, confirmedAt: at }
        return donation
      },
      awardSupporterBadge,
      listByUser: async () => [donation],
    }

    const rawBody = JSON.stringify({ providerRef: 'don_1', status: 'succeeded' })
    const sig = signDonationWebhook(rawBody, 'wh-sec')
    const run = handleDonationWebhook({
      repo,
      mailer: { send },
      clock: { now: () => new Date('2026-12-07T10:05:00Z') },
      webhookSecret: 'wh-sec',
    })

    expect(await run({ rawBody, signature: sig, providerRef: 'don_1', status: 'succeeded' })).toEqual({
      ok: true,
      value: { applied: true },
    })
    expect(awardSupporterBadge).toHaveBeenCalledWith('u-1')
    expect(send).toHaveBeenCalledTimes(1)
    expect((send.mock.calls[0] as unknown as [{ text: string }])[0].text).toContain('non déductible')

    // Second webhook delivery is idempotent (no duplicate badge or receipt)
    expect(await run({ rawBody, signature: sig, providerRef: 'don_1', status: 'succeeded' })).toEqual({
      ok: true,
      value: { applied: false },
    })
    expect(awardSupporterBadge).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledTimes(1)
  })
})
