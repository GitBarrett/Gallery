import { CommentParams } from '../../../../shared/contracts/comments'
import type { LikeResponse } from '../../../../shared/contracts/photos'
import { orThrow } from '../../../modules/social'
import { requireContext } from '../../../platform/auth-context'

// Unlike of a comment (T-57x): 401 without a session, 403 for a sanctioned member, 404 for a comment not shown;
// idempotent.
export default defineEventHandler(async (event): Promise<LikeResponse> => {
  const { container, actor } = await requireContext(event)
  const { id } = await getValidatedRouterParams(event, CommentParams.parse)
  return orThrow(await container.social.likeComment({ actor, commentId: id, like: false }))
})
