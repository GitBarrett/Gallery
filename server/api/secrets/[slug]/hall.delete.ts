import { z } from '../../../../shared/contracts/zod'
import { orThrow } from '../../../modules/secrets'
import { requireContext } from '../../../platform/auth-context'

const Params = z.strictObject({ slug: z.string().min(1).max(64) })

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const { slug } = await getValidatedRouterParams(event, Params.parse)
  orThrow(await container.secrets.withdrawHall({ slug, userId: actor.id }))
  return { ok: true }
})
