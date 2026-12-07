import { z } from '../../../../../shared/contracts/zod'
import { SetSecretQuestStatusBody, type AdminSecretQuestView } from '../../../../../shared/contracts/secrets'
import { orThrow } from '../../../../modules/secrets'
import { requireContext } from '../../../../platform/auth-context'

const Params = z.strictObject({ id: z.uuid() })

export default defineEventHandler(async (event): Promise<AdminSecretQuestView> => {
  const { container, actor } = await requireContext(event)
  const { id } = await getValidatedRouterParams(event, Params.parse)
  const { status } = await readValidatedBody(event, SetSecretQuestStatusBody.parse)
  return orThrow(await container.secrets.adminSetStatus({ actor, questId: id, status }))
})
