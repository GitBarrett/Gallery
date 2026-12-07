import { CreateDonationBody, type DonationCheckoutResponse } from '../../../shared/contracts/donations'
import { orThrow } from '../../modules/donations'
import { AppError } from '../../platform/http-errors'

export default defineEventHandler(async (event): Promise<DonationCheckoutResponse> => {
  const { container, actor } = event.context
  if (!(await container.settings())['features.donations']) throw new AppError('NOT_FOUND', 'Not found')
  const body = await readValidatedBody(event, CreateDonationBody.parse)
  const res = orThrow(await container.donations.createCheckout({ userId: actor?.id ?? null, ...body }))
  setResponseStatus(event, 201)
  return res
})
