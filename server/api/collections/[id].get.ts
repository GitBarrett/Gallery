import { z } from '../../../shared/contracts/zod'
import { UserPhotosQuery } from '../../../shared/contracts/photos'
import type { CollectionDetailResponse } from '../../../shared/contracts/social'
import { orThrow } from '../../modules/social'
import { AppError } from '../../platform/http-errors'

const IdParams = z.strictObject({ id: z.uuid() })

export default defineEventHandler(async (event): Promise<CollectionDetailResponse> => {
  const { container } = event.context
  if (!(await container.settings())['features.collections']) throw new AppError('NOT_FOUND', 'Not found')
  const { id } = await getValidatedRouterParams(event, IdParams.parse)
  const query = UserPhotosQuery.parse(getQuery(event))
  const detail = orThrow(
    await container.social.getCollection({ id, viewerId: event.context.actor?.id ?? null, ...query }),
  )
  return {
    ...detail,
    items: detail.items.map((item: (typeof detail.items)[number]) => ({
      ...item,
      publishedAt: item.publishedAt.toISOString(),
    })),
  }
})
