import { requireContext } from '../../../platform/auth-context'
import { AppError } from '../../../platform/http-errors'

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  if (!(await container.settings())['features.easterEggs']) throw new AppError('NOT_FOUND', 'Not found')
  return container.identity.claimNinjaLooter({ userId: actor.id })
})
