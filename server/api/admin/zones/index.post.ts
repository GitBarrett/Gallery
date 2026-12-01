import { setResponseStatus } from 'h3'
import { CreateZoneBody } from '../../../../shared/contracts/catalog'
import { catalogOrThrow } from '../../../modules/catalog'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, CreateZoneBody.parse)
  catalogOrThrow(await container.catalog.adminCreateZone({ actor, ...body }))
  setResponseStatus(event, 204)
})
