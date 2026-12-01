import { setResponseStatus } from 'h3'
import { GameVersionParams, UpdateGameVersionBody } from '../../../../shared/contracts/catalog'
import { catalogOrThrow } from '../../../modules/catalog'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const { slug } = await getValidatedRouterParams(event, GameVersionParams.parse)
  const body = await readValidatedBody(event, UpdateGameVersionBody.parse)
  catalogOrThrow(await container.catalog.adminUpdateVersion({ actor, slug, ...body }))
  setResponseStatus(event, 204)
})
