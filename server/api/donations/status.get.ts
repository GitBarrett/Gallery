import { z } from '../../../shared/contracts/zod'
import type { DonationStatusResponse } from '../../../shared/contracts/donations'
import { orThrow } from '../../modules/donations'
import { AppError } from '../../platform/http-errors'

const Query = z.strictObject({ ref: z.string().min(1).max(200) })

export default defineEventHandler(async (event): Promise<DonationStatusResponse> => {
  const { container } = event.context
  if (!(await container.settings())['features.donations']) throw new AppError('NOT_FOUND', 'Not found')
  const { ref } = Query.parse(getQuery(event))
  return orThrow(await container.donations.status({ providerRef: ref }))
})
