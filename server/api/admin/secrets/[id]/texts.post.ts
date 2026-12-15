import { z } from '../../../../../shared/contracts/zod'
import { SetSecretQuestTextsBody, type AdminSecretQuestView } from '../../../../../shared/contracts/secrets'
import { orThrow } from '../../../../modules/secrets'
import { requireContext } from '../../../../platform/auth-context'

const Params = z.strictObject({ id: z.uuid() })

// The admin writes the terminal intro and the loot names of a quest (US-81.6, T-74e). Audited.
export default defineEventHandler(async (event): Promise<AdminSecretQuestView> => {
  const { container, actor } = await requireContext(event)
  const { id } = await getValidatedRouterParams(event, Params.parse)
  const texts = await readValidatedBody(event, SetSecretQuestTextsBody.parse)
  return orThrow(await container.secrets.adminSetTexts({ actor, questId: id, ...texts }))
})
