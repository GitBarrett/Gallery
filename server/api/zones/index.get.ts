import type { ZonesResponse } from '../../../shared/contracts/catalog'

// Zones of the Zone field's two lists (T-57o), for every visitor (annexe B, "Lectures publiques"); cached at the edge.
export default defineEventHandler(async (event): Promise<ZonesResponse> => {
  setResponseHeader(event, 'cache-control', 'public, max-age=60, stale-while-revalidate=300')
  return { zones: await event.context.container.catalog.listZones() }
})
