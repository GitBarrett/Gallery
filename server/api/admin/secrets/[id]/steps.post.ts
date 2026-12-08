import { z } from '../../../../../shared/contracts/zod'
import { AddSecretStepBody } from '../../../../../shared/contracts/secrets'
import { orThrow } from '../../../../modules/secrets'
import { requireContext } from '../../../../platform/auth-context'

const Params = z.strictObject({ id: z.uuid() })

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const { id } = await getValidatedRouterParams(event, Params.parse)
  const body = await readValidatedBody(event, AddSecretStepBody.parse)
  orThrow(await container.secrets.adminAddStep({ actor, questId: id, ...body }))
  return { ok: true }
})
