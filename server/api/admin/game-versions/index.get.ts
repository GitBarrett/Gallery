import type { AdminGameVersionsResponse } from '../../../../shared/contracts/catalog'
import { catalogOrThrow } from '../../../modules/catalog'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event): Promise<AdminGameVersionsResponse> => {
  const { container, actor } = await requireContext(event)
  return { versions: catalogOrThrow(await container.catalog.adminListVersions({ actor })) }
})
