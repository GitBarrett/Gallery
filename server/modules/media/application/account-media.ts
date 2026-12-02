import { AVATAR_SIZES, avatarPath } from '../../../../shared/domain/avatar-file'
import { avatarIncomingKey, avatarKey, type AvatarAccounts } from './avatars'
import { incomingKey, type CachePurger, type ObjectStorage } from './ports'
import { trashCapture } from './serve-image'

/** Port: every capture of an account, whatever its status. */
export interface AccountCaptures {
  idsOf(userId: string): Promise<string[]>
}

/**
 * Files of a purged account (US-09.2): each capture as a deleted one (original and variants to `trash/`, emptied by
 * the R2 lifecycle after 30 days, addresses purged), an upload never completed, and the avatar versions. Called
 * before the rows that list them are deleted; a replay finds the objects already gone.
 */
export const purgeAccountMedia =
  (deps: {
    captures: AccountCaptures
    accounts: Pick<AvatarAccounts, 'findAvatar'>
    storage: ObjectStorage
    purger: CachePurger
    siteUrl: string
  }) =>
  async (userId: string): Promise<void> => {
    for (const photoId of await deps.captures.idsOf(userId)) {
      await deps.storage.delete(incomingKey(photoId))
      await trashCapture(deps)(photoId)
    }
    const avatar = await deps.accounts.findAvatar(userId)
    for (const version of [avatar?.current, avatar?.pending]) {
      if (!version) continue
      for (const size of AVATAR_SIZES) await deps.storage.delete(avatarKey(userId, version, size))
      await deps.storage.delete(avatarIncomingKey(userId, version))
    }
    if (avatar?.current)
      await deps.purger.purge(
        AVATAR_SIZES.map((size) => `${deps.siteUrl}${avatarPath(userId, avatar.current)}/${size}`),
      )
  }
