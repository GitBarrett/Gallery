import type { MyDonationsResponse } from '../../../shared/contracts/donations'
import type { StoredDonation } from '../../modules/donations'
import { requireContext } from '../../platform/auth-context'
import { AppError } from '../../platform/http-errors'

export default defineEventHandler(async (event): Promise<MyDonationsResponse> => {
  const { container, actor } = await requireContext(event)
  if (!(await container.settings())['features.donations']) throw new AppError('NOT_FOUND', 'Not found')
  const items = await container.donations.myDonations({ userId: actor.id })
  return {
    items: items.map((d: StoredDonation) => ({
      id: d.id,
      amountCents: d.amountCents,
      currency: d.currency,
      status: d.status,
      badgeOptIn: d.badgeOptIn,
      createdAt: d.createdAt.toISOString(),
      confirmedAt: d.confirmedAt?.toISOString() ?? null,
    })),
  }
})
