import type { DonationProvider } from '../application/ports'

export const fakeDonationProvider = (): DonationProvider => ({
  async createCheckout({ providerRef, siteUrl }) {
    return {
      checkoutUrl: `${siteUrl.replace(/\/$/, '')}/support/thank-you?ref=${encodeURIComponent(providerRef)}`,
    }
  },
})
