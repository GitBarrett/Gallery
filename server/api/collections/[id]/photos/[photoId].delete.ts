import { z } from '../../../../../shared/contracts/zod'
import { orThrow } from '../../../../modules/social'
import { requireContext } from '../../../../platform/auth-context'
import { AppError } from '../../../../platform/http-errors'

const PhotoParams = z.strictObject({ id: z.uuid(), photoId: z.uuid() })

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  if (!(await container.settings())['features.collections']) throw new AppError('NOT_FOUND', 'Not found')
  const { id, photoId } = await getValidatedRouterParams(event, PhotoParams.parse)
  orThrow(await container.social.removePhotoFromCollection({ actor, collectionId: id, photoId }))
  return { ok: true }
})
