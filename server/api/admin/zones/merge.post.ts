import { setResponseStatus } from 'h3'
import { MergeZoneBody } from '../../../../shared/contracts/catalog'
import { catalogOrThrow } from '../../../modules/catalog'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, MergeZoneBody.parse)
  catalogOrThrow(await container.catalog.adminMergeZone({ actor, ...body }))
  setResponseStatus(event, 204)
})
