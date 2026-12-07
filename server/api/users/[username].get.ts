import { ProfileParams, type ProfileResponse } from '../../../shared/contracts/auth'
import { orThrow } from '../../modules/identity'

// Public profile (US-05.3), open to everyone (08-securite.md annexe B); 404 for an unknown, banned or deleted account.
// Its counters come from the gallery (Q122), under the name found (a former one leads to the current profile).
export default defineEventHandler(async (event): Promise<ProfileResponse> => {
  const { username } = await getValidatedRouterParams(event, ProfileParams.parse)
  const { identity, gallery } = event.context.container
  const profile = orThrow(await identity.getProfile({ username }))
  const stats = await gallery.authorStats({ username: profile.username })
  return { ...profile, memberSince: profile.memberSince.toISOString(), stats }
})
