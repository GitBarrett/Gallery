import { z } from './zod'

export const MIN_DONATION_CENTS = 200
export const MAX_DONATION_CENTS = 100_000

/** POST /api/donations/checkout (US-76.1, US-76.2, US-77.1, T-68). */
export const CreateDonationBody = z.strictObject({
  amountCents: z.int().min(MIN_DONATION_CENTS).max(MAX_DONATION_CENTS),
  badgeOptIn: z.boolean().default(false),
  email: z.email().max(254).optional(),
})
export type CreateDonationBody = z.infer<typeof CreateDonationBody>

export const DonationCheckoutResponse = z.strictObject({
  id: z.uuid(),
  providerRef: z.string(),
  checkoutUrl: z.string(),
})
export type DonationCheckoutResponse = z.infer<typeof DonationCheckoutResponse>

export const DonationWebhookBody = z.strictObject({
  providerRef: z.string().min(1).max(200),
  status: z.enum(['succeeded', 'failed', 'canceled']),
  donorEmail: z.email().max(254).nullable().optional(),
})
export type DonationWebhookBody = z.infer<typeof DonationWebhookBody>

export const DonationStatusResponse = z.strictObject({
  status: z.enum(['pending', 'succeeded', 'failed', 'canceled']),
  amountCents: z.int().min(MIN_DONATION_CENTS),
  currency: z.string(),
})
export type DonationStatusResponse = z.infer<typeof DonationStatusResponse>

export const MyDonationItem = z.strictObject({
  id: z.uuid(),
  amountCents: z.int().min(MIN_DONATION_CENTS),
  currency: z.string(),
  status: z.enum(['pending', 'succeeded', 'failed', 'canceled']),
  badgeOptIn: z.boolean(),
  createdAt: z.iso.datetime(),
  confirmedAt: z.iso.datetime().nullable(),
})
export type MyDonationItem = z.infer<typeof MyDonationItem>

export const MyDonationsResponse = z.strictObject({
  items: z.array(MyDonationItem),
})
export type MyDonationsResponse = z.infer<typeof MyDonationsResponse>
