import { UserPhotosQuery, type PhotosResponse } from '../../../shared/contracts/photos'
import { orThrow, type GridCapture } from '../../modules/gallery'
import { requireContext } from '../../platform/auth-context'

// Captures liked by the signed-in member (Q122, T-57ao), private to the member (annexe B, row "Compte").
export default defineEventHandler(async (event): Promise<PhotosResponse> => {
  const { container, actor } = await requireContext(event)
  const query = await getValidatedQuery(event, UserPhotosQuery.parse)
  const { items, nextCursor } = orThrow(await container.gallery.myLikedCaptures({ userId: actor.id, ...query }))
  return {
    items: items.map((item: GridCapture) => ({ ...item, publishedAt: item.publishedAt.toISOString() })),
    nextCursor,
  }
})
