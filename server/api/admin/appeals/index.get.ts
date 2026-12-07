import { moderationOrThrow, type StoredAppeal } from '../../../modules/moderation'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const items = moderationOrThrow(await container.moderation.listPendingAppeals({ actor }))
  return { items: items.map((a: StoredAppeal) => ({ ...a, createdAt: a.createdAt.toISOString() })) }
})
