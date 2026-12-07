import { z } from '../../../shared/contracts/zod'
import { orThrow } from '../../modules/social'
import { requireContext } from '../../platform/auth-context'
import { AppError } from '../../platform/http-errors'

const IdParams = z.strictObject({ id: z.uuid() })

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  if (!(await container.settings())['features.collections']) throw new AppError('NOT_FOUND', 'Not found')
  const { id } = await getValidatedRouterParams(event, IdParams.parse)
  orThrow(await container.social.deleteCollection({ actor, id }))
  return { ok: true }
})
