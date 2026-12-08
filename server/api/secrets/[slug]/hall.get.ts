import { z } from '../../../../shared/contracts/zod'
import type { HallOfSeekersResponse } from '../../../../shared/contracts/secrets'
import { orThrow } from '../../../modules/secrets'

const Params = z.strictObject({ slug: z.string().min(1).max(64) })

export default defineEventHandler(async (event): Promise<HallOfSeekersResponse> => {
  const { container } = event.context
  const { slug } = await getValidatedRouterParams(event, Params.parse)
  return orThrow(await container.secrets.hall({ slug }))
})
