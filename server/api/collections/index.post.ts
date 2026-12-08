import { CreateCollectionBody, type CollectionSummary } from '../../../shared/contracts/social'
import { orThrow } from '../../modules/social'
import { requireContext } from '../../platform/auth-context'
import { AppError } from '../../platform/http-errors'

export default defineEventHandler(async (event): Promise<CollectionSummary> => {
  const { container, actor } = await requireContext(event)
  if (!(await container.settings())['features.collections']) throw new AppError('NOT_FOUND', 'Not found')
  const body = await readValidatedBody(event, CreateCollectionBody.parse)
  const created = orThrow(await container.social.createCollection({ actor, ...body }))
  setResponseStatus(event, 201)
  return { ...created, createdAt: created.createdAt.toISOString() }
})
