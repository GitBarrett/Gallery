import { CommentsQuery, type CommentsResponse } from '../../../../shared/contracts/comments'
import { PhotoParams } from '../../../../shared/contracts/photos'
import { orThrow, type CommentThread, type CommentView } from '../../../modules/social'
import { getContext } from '../../../platform/auth-context'

const serialised = (c: CommentView) => ({
  ...c,
  createdAt: c.createdAt.toISOString(),
  editedAt: c.editedAt?.toISOString() ?? null,
})
const thread = (c: CommentThread) => ({ ...serialised(c), replies: c.replies.map(serialised) })

// The comments of a public capture (US-31.1), for every visitor (annexe B), with the likes of the member reading them
// (T-57x); never cached: they change with each post and with the reader.
export default defineEventHandler(async (event): Promise<CommentsResponse> => {
  const { id } = await getValidatedRouterParams(event, PhotoParams.parse)
  const query = await getValidatedQuery(event, CommentsQuery.parse)
  const { container, actor } = await getContext(event)
  const page = orThrow(await container.social.listComments({ photoId: id, ...query, viewerId: actor?.id }))
  setResponseHeader(event, 'cache-control', 'no-store')
  return { items: page.items.map(thread), nextCursor: page.nextCursor }
})
