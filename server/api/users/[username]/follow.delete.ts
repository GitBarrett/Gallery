import { ProfileParams } from '../../../../shared/contracts/auth'
import type { FollowStateResponse } from '../../../../shared/contracts/social'
import { orThrow } from '../../../modules/social'
import { requireContext } from '../../../platform/auth-context'
import { AppError } from '../../../platform/http-errors'

export default defineEventHandler(async (event): Promise<FollowStateResponse> => {
  const { container, actor } = await requireContext(event)
  if (!(await container.settings())['features.follows']) throw new AppError('NOT_FOUND', 'Not found')
  const { username } = await getValidatedRouterParams(event, ProfileParams.parse)
  return orThrow(await container.social.unfollowUser({ actor, username }))
})
