import { CreateAppealBody } from '../../shared/contracts/moderation'
import { moderationOrThrow } from '../modules/moderation'
import { requireContext } from '../platform/auth-context'

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, CreateAppealBody.parse)
  const created = moderationOrThrow(await container.moderation.submitAppeal({ actor, ...body }))
  setResponseStatus(event, 201)
  return { ...created, createdAt: created.createdAt.toISOString() }
})
