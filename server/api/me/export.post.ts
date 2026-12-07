import { orThrow } from '../../modules/identity'
import { requireContext } from '../../platform/auth-context'

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const result = orThrow(await container.identity.requestDataExport({ actor }))
  setResponseStatus(event, 202)
  return result
})
