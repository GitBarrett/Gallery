export type DonationStatus = 'pending' | 'succeeded' | 'failed' | 'canceled'

export interface StoredDonation {
  id: string
  providerRef: string
  userId: string | null
  donorEmail: string | null
  amountCents: number
  currency: string
  status: DonationStatus
  badgeOptIn: boolean
  createdAt: Date
  confirmedAt: Date | null
}

export interface DonationsRepository {
  createPending(input: {
    providerRef: string
    userId: string | null
    donorEmail: string | null
    amountCents: number
    currency: string
    badgeOptIn: boolean
  }): Promise<StoredDonation>
  findByProviderRef(providerRef: string): Promise<StoredDonation | null>
  /** Transitions a `pending` donation; returns false if already finalized (idempotence, US-76.4). */
  finalize(
    providerRef: string,
    status: Exclude<DonationStatus, 'pending'>,
    donorEmail: string | null,
    at: Date,
  ): Promise<StoredDonation | null>
  awardSupporterBadge(userId: string): Promise<void>
  listByUser(userId: string): Promise<StoredDonation[]>
}

export interface DonationProvider {
  createCheckout(input: {
    amountCents: number
    currency: string
    providerRef: string
    siteUrl: string
  }): Promise<{ checkoutUrl: string }>
}

export interface DonationMailer {
  send(message: { to: string; subject: string; text: string }): Promise<void>
}
