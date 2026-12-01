import { setResponseStatus } from 'h3'
import { GameVersionParams } from '../../../../shared/contracts/catalog'
import { catalogOrThrow } from '../../../modules/catalog'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const { slug } = await getValidatedRouterParams(event, GameVersionParams.parse)
  catalogOrThrow(await container.catalog.adminDeleteVersion({ actor, slug }))
  setResponseStatus(event, 204)
})
