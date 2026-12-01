import { setResponseStatus } from 'h3'
import { CreateGameVersionBody } from '../../../../shared/contracts/catalog'
import { catalogOrThrow } from '../../../modules/catalog'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, CreateGameVersionBody.parse)
  catalogOrThrow(await container.catalog.adminCreateVersion({ actor, ...body }))
  setResponseStatus(event, 204)
})
