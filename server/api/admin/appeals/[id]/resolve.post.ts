import { z } from '../../../../../shared/contracts/zod'
import { ResolveAppealBody } from '../../../../../shared/contracts/moderation'
import { moderationOrThrow } from '../../../../modules/moderation'
import { requireContext } from '../../../../platform/auth-context'

const Params = z.strictObject({ id: z.uuid() })

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const { id } = await getValidatedRouterParams(event, Params.parse)
  const body = await readValidatedBody(event, ResolveAppealBody.parse)
  moderationOrThrow(await container.moderation.resolveAppeal({ actor, appealId: id, ...body }))
  return { ok: true }
})
