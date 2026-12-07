import { UserPhotosQuery } from '../../shared/contracts/photos'
import type { FollowingFeedResponse } from '../../shared/contracts/social'
import { orThrow, type GridCapture } from '../modules/gallery'
import { requireContext } from '../platform/auth-context'
import { AppError } from '../platform/http-errors'

export default defineEventHandler(async (event): Promise<FollowingFeedResponse> => {
  const { container, actor } = await requireContext(event)
  if (!(await container.settings())['features.follows']) throw new AppError('NOT_FOUND', 'Not found')
  const query = UserPhotosQuery.parse(getQuery(event))
  const { items, nextCursor } = orThrow(await container.gallery.followingFeed({ userId: actor.id, ...query }))
  const suggestions =
    items.length === 0 && !query.cursor ? await container.social.suggestedPhotographers({ viewerId: actor.id }) : []
  return {
    items: items.map((item: GridCapture) => ({ ...item, publishedAt: item.publishedAt.toISOString() })),
    nextCursor,
    suggestions,
  }
})
