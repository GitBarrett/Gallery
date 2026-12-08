import { DonationWebhookBody } from '../../../shared/contracts/donations'
import { orThrow } from '../../modules/donations'
import { AppError } from '../../platform/http-errors'

export default defineEventHandler(async (event) => {
  const { container } = event.context
  if (!(await container.settings())['features.donations']) throw new AppError('NOT_FOUND', 'Not found')
  const rawBody = (await readRawBody(event)) ?? ''
  const signature = getHeader(event, 'x-donation-signature') ?? ''
  const parsed = DonationWebhookBody.parse(JSON.parse(rawBody || '{}'))
  return orThrow(await container.donations.handleWebhook({ rawBody, signature, ...parsed }))
})
