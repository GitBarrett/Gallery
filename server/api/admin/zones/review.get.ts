import type { CustomZonesResponse } from '../../../../shared/contracts/catalog'
import { catalogOrThrow } from '../../../modules/catalog'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event): Promise<CustomZonesResponse> => {
  const { container, actor } = await requireContext(event)
  return { zones: catalogOrThrow(await container.catalog.adminListCustomZones({ actor })) }
})
