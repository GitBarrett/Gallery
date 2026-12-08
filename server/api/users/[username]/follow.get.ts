import { ProfileParams } from '../../../../shared/contracts/auth'
import type { FollowStateResponse } from '../../../../shared/contracts/social'
import { orThrow } from '../../../modules/social'
import { AppError } from '../../../platform/http-errors'

export default defineEventHandler(async (event): Promise<FollowStateResponse> => {
  const { container } = event.context
  if (!(await container.settings())['features.follows']) throw new AppError('NOT_FOUND', 'Not found')
  const { username } = await getValidatedRouterParams(event, ProfileParams.parse)
  return orThrow(await container.social.getFollowState({ viewerId: event.context.actor?.id ?? null, username }))
})
