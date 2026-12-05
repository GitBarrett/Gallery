import { MeUpdateBody, type MeResponse } from '../../shared/contracts/auth'
import { avatarPath } from '../../shared/domain/avatar-file'
import { orThrow } from '../modules/identity'
import { requireContext } from '../platform/auth-context'

// Username, bio, language, faction (T-57p), announcement emails (T-57r), banner (T-57z) and notification preferences of the signed-in member (US-05.1, US-05.4, US-07.1,
// US-07.5; 08-securite.md annexe B, row "Compte"): 401 without a session, 429 within 30 days of the last username
// change, 409 when taken, 400 if invalid, 403 for the bio of a suspended member.
export default defineEventHandler(async (event): Promise<MeResponse> => {
  const { container, actor } = await requireContext(event)
  const { username, bio, locale, faction, announcements, notificationPrefs, coverPhotoId } = await readValidatedBody(
    event,
    MeUpdateBody.parse,
  )
  const profile = { bio, locale, faction, announcements, notificationPrefs, coverPhotoId }
  if (Object.values(profile).some((v) => v !== undefined))
    orThrow(await container.identity.updateProfile({ actor, ...profile }))
  if (username) orThrow(await container.identity.changeUsername({ userId: actor.id, username }))
  const mfaStatus = await container.identity.mfaStatus(actor)
  return {
    id: actor.id,
    username: username ?? actor.username,
    role: actor.role,
    emailVerified: actor.emailVerified,
    avatarUrl: avatarPath(actor.id, actor.avatar),
    mfaStatus,
  }
})
