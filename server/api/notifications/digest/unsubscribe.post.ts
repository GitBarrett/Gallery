import { z } from '../../../../shared/contracts/zod'
import { orThrow } from '../../../modules/social'

const Query = z.strictObject({ token: z.string().min(1).max(512) })

export default defineEventHandler(async (event) => {
  const { token } = Query.parse(getQuery(event))
  orThrow(await event.context.container.notifications.unsubscribeDigest({ token }))
  return { ok: true }
})
