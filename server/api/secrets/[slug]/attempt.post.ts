import { z } from '../../../../shared/contracts/zod'
import { SecretAttemptBody, type SecretAttemptResponse } from '../../../../shared/contracts/secrets'
import { orThrow } from '../../../modules/secrets'

const Params = z.strictObject({ slug: z.string().min(1).max(64) })

export default defineEventHandler(async (event): Promise<SecretAttemptResponse> => {
  const { container, actor } = event.context
  const { slug } = await getValidatedRouterParams(event, Params.parse)
  const body = await readValidatedBody(event, SecretAttemptBody.parse)
  const ipKey = getRequestIP(event, { xForwardedFor: true }) ?? '0.0.0.0'
  return orThrow(await container.secrets.attempt({ slug, userId: actor?.id ?? null, ipKey, ...body }))
})
