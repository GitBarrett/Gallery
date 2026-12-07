import { api } from '~/services/api'

export function useDonationStatus(refCode: string) {
  return useAsyncData(`donation-status:${refCode}`, () =>
    api.donationStatus(refCode, useRequestFetch()).catch(() => null),
  )
}
