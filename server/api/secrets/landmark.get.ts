import type { SecretLandmarkResponse } from '../../../shared/contracts/secrets'

export default defineEventHandler(async (event): Promise<SecretLandmarkResponse> => {
  const { container } = event.context
  return container.secrets.landmark()
})
