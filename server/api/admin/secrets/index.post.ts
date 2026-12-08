import { CreateSecretQuestBody, type AdminSecretQuestView } from '../../../../shared/contracts/secrets'
import { orThrow } from '../../../modules/secrets'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event): Promise<AdminSecretQuestView> => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, CreateSecretQuestBody.parse)
  const created = orThrow(await container.secrets.adminCreate({ actor, ...body }))
  setResponseStatus(event, 201)
  return created
})
