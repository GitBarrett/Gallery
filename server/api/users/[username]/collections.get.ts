import { ProfileParams } from '../../../../shared/contracts/auth'
import type { CollectionsResponse } from '../../../../shared/contracts/social'
import { orThrow, type CollectionSummaryRow } from '../../../modules/social'
import { AppError } from '../../../platform/http-errors'

export default defineEventHandler(async (event): Promise<CollectionsResponse> => {
  const { container } = event.context
  if (!(await container.settings())['features.collections']) throw new AppError('NOT_FOUND', 'Not found')
  const { username } = await getValidatedRouterParams(event, ProfileParams.parse)
  const items = orThrow(
    await container.social.listUserCollections({ username, viewerId: event.context.actor?.id ?? null }),
  )
  return { items: items.map((c: CollectionSummaryRow) => ({ ...c, createdAt: c.createdAt.toISOString() })) }
})
