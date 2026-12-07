import type { CollectionsResponse } from '../../../shared/contracts/social'
import type { CollectionSummaryRow } from '../../modules/social'
import { requireContext } from '../../platform/auth-context'
import { AppError } from '../../platform/http-errors'

export default defineEventHandler(async (event): Promise<CollectionsResponse> => {
  const { container, actor } = await requireContext(event)
  if (!(await container.settings())['features.collections']) throw new AppError('NOT_FOUND', 'Not found')
  const items = await container.social.listMyCollections({ actorId: actor.id })
  return { items: items.map((c: CollectionSummaryRow) => ({ ...c, createdAt: c.createdAt.toISOString() })) }
})
