// donations module (03-architecture.md § Modules, T-68, T-69, v1.1 behind features.donations).
export type {
  DonationMailer,
  DonationProvider,
  DonationsRepository,
  DonationStatus,
  StoredDonation,
} from './application/ports'
export {
  createDonationCheckout,
  getDonationStatus,
  handleDonationWebhook,
  listMyDonations,
  type DonationError,
} from './application/donations'
export { drizzleDonationsRepository } from './infrastructure/drizzle-donations-repository'
export { fakeDonationProvider } from './infrastructure/fake-donation-provider'
export { orThrow } from './interface/donations-http'
