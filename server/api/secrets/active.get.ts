import type { ActiveSecretQuestResponse } from '../../../shared/contracts/secrets'

export default defineEventHandler(async (event): Promise<ActiveSecretQuestResponse> => {
  const { container } = event.context
  return container.secrets.active()
})
