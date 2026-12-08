import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  return container.identity.acceptCurrentTerms({ actor })
})
