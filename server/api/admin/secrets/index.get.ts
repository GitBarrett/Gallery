import type { AdminSecretQuestView } from '../../../../shared/contracts/secrets'
import { orThrow } from '../../../modules/secrets'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event): Promise<{ items: AdminSecretQuestView[] }> => {
  const { container, actor } = await requireContext(event)
  return { items: orThrow(await container.secrets.adminList({ actor })) }
})
