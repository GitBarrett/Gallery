import { describe, expect, it, vi } from 'vitest'
import { signDonationWebhook } from '../domain/donations'
import { createDonationCheckout, getDonationStatus, handleDonationWebhook, listMyDonations } from './donations'
import type { DonationsRepository, StoredDonation } from './ports'

const pending: StoredDonation = {
  id: 'd-1',
  providerRef: 'don_1',
  userId: 'u-1',
  donorEmail: null,
  amountCents: 500,
  currency: 'EUR',
  status: 'pending',
  badgeOptIn: false,
  createdAt: new Date('2026-12-07T10:00:00Z'),
  confirmedAt: null,
}
const clock = { now: () => new Date('2026-12-07T10:05:00Z') }
const SECRET = 'wh-sec'

/** Repository fake: `finalize` only succeeds once, like the conditional update in the adapter. */
function repo(donation: StoredDonation, over: Partial<DonationsRepository> = {}): DonationsRepository {
  let current = donation
  return {
    createPending: async (input) => ({ ...current, ...input, id: 'd-new' }) as StoredDonation,
    findByProviderRef: async () => current,
    finalize: async (_ref, status, email, at) => {
      if (current.status !== 'pending') return null
      current = { ...current, status, donorEmail: email ?? current.donorEmail, confirmedAt: at }
      return current
    },
    awardSupporterBadge: async () => {},
    listByUser: async () => [current],
    ...over,
  }
}

const webhook = (r: DonationsRepository, mailer = { send: vi.fn(async () => {}) }) =>
  handleDonationWebhook({ repo: r, mailer, clock, webhookSecret: SECRET })

describe('donations rules (US-76, US-77)', () => {
  it('US-76.1 refuses an amount below the minimum before any provider call', async () => {
    const createCheckout = vi.fn(async () => ({ checkoutUrl: 'x' }))
    const res = await createDonationCheckout({
      repo: repo(pending),
      provider: { createCheckout },
      ids: { next: () => 'abc' },
      siteUrl: 'https://example.test',
    })({ userId: null, amountCents: 50, badgeOptIn: false })
    expect(res).toEqual({ ok: false, error: { kind: 'invalid', field: 'amountCents', reason: 'below_minimum' } })
    expect(createCheckout).not.toHaveBeenCalled()
  })

  it('US-76.1 creates a pending donation and returns the provider checkout link', async () => {
    const createCheckout = vi.fn(async () => ({ checkoutUrl: 'https://pay.example/1' }))
    const res = await createDonationCheckout({
      repo: repo(pending),
      provider: { createCheckout },
      ids: { next: () => 'abc' },
      siteUrl: 'https://example.test',
    })({ userId: 'u-1', amountCents: 500, badgeOptIn: true, email: 'donor@example.com' })
    expect(res).toEqual({
      ok: true,
      value: { id: 'd-new', providerRef: 'don_abc', checkoutUrl: 'https://pay.example/1' },
    })
    expect(createCheckout).toHaveBeenCalledWith({
      amountCents: 500,
      currency: 'EUR',
      providerRef: 'don_abc',
      siteUrl: 'https://example.test',
    })
  })

  it('US-76.4 refuses a webhook whose signature does not match', async () => {
    const res = await webhook(repo(pending))({
      rawBody: '{}',
      signature: 'bad',
      providerRef: 'don_1',
      status: 'succeeded',
    })
    expect(res).toEqual({ ok: false, error: { kind: 'forbidden', reason: 'invalid_signature' } })
  })

  it('US-76.4 ignores a webhook for a donation already finalized', async () => {
    const r = repo({ ...pending, status: 'succeeded' })
    const rawBody = '{"x":1}'
    const res = await webhook(r)({
      rawBody,
      signature: signDonationWebhook(rawBody, SECRET),
      providerRef: 'don_1',
      status: 'succeeded',
    })
    expect(res).toEqual({ ok: true, value: { applied: false } })
  })

  it('US-77.3 sends no badge and no receipt for a failed donation', async () => {
    const awardSupporterBadge = vi.fn(async () => {})
    const send = vi.fn(async () => {})
    const rawBody = '{"status":"failed"}'
    const res = await webhook(repo({ ...pending, badgeOptIn: true, userId: 'u-1' }, { awardSupporterBadge }), { send })(
      {
        rawBody,
        signature: signDonationWebhook(rawBody, SECRET),
        providerRef: 'don_1',
        status: 'failed',
        donorEmail: 'donor@example.com',
      },
    )
    expect(res).toEqual({ ok: true, value: { applied: true } })
    expect(awardSupporterBadge).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it('US-77.1 awards no badge when the donor did not opt in, and falls back to the webhook email for the receipt', async () => {
    const awardSupporterBadge = vi.fn(async () => {})
    const send = vi.fn(async () => {})
    const rawBody = '{"status":"succeeded"}'
    await webhook(repo({ ...pending, badgeOptIn: false, userId: 'u-1' }, { awardSupporterBadge }), { send })({
      rawBody,
      signature: signDonationWebhook(rawBody, SECRET),
      providerRef: 'don_1',
      status: 'succeeded',
      donorEmail: 'donor@example.com',
    })
    expect(awardSupporterBadge).not.toHaveBeenCalled()
    expect(send).toHaveBeenCalledTimes(1)
    expect((send.mock.calls[0] as unknown as [{ to: string }])[0]).toMatchObject({ to: 'donor@example.com' })
  })

  it('US-77.3 sends no receipt when no email is known, and no badge for a guest donation', async () => {
    const awardSupporterBadge = vi.fn(async () => {})
    const send = vi.fn(async () => {})
    const rawBody = '{"status":"succeeded"}'
    await webhook(repo({ ...pending, badgeOptIn: true, userId: null }, { awardSupporterBadge }), { send })({
      rawBody,
      signature: signDonationWebhook(rawBody, SECRET),
      providerRef: 'don_1',
      status: 'succeeded',
    })
    expect(awardSupporterBadge).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it('US-76.5 reports the status of a known donation, and refuses an unknown one', async () => {
    const found = await getDonationStatus({ repo: repo(pending, { findByProviderRef: async () => null }) })({
      providerRef: 'missing',
    })
    expect(found).toEqual({ ok: false, error: { kind: 'not_found' } })
    const known = await getDonationStatus({ repo: repo(pending) })({ providerRef: 'don_1' })
    expect(known).toEqual({ ok: true, value: { status: 'pending', amountCents: 500, currency: 'EUR' } })
  })

  it('US-76.5 lists the donations of a member', async () => {
    const listByUser = vi.fn(async () => [pending])
    expect(await listMyDonations({ repo: repo(pending, { listByUser }) })({ userId: 'u-1' })).toEqual([pending])
    expect(listByUser).toHaveBeenCalledWith('u-1')
  })
})
