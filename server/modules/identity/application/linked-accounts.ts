import { err, ok } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import { requireReauth } from '../domain/policies'
import { accountOf } from './email-change'
import type { IdentityResult } from './email-tokens'
import type { Actor, IdentityRepository, OAuthProviderName } from './ports'

/**
 * Unlinks a Google or Battle.net account from the signed-in member (US-07.4), own account only (08-securite.md
 * annexe B, row "Compte"); a provider not linked to it is not found. Refused when no sign-in method would remain: no
 * password and no other provider; then without a reauthentication of less than 5 min (ASVS E5). Checked and deleted
 * in one transaction, so two unlinks at once cannot both pass. The owner gets an email (ASVS E4).
 */
export const unlinkOAuth =
  (deps: { uow: UnitOfWork<IdentityRepository>; clock: Clock }) =>
  async (cmd: { actor: Pick<Actor, 'id' | 'reauthAt'>; provider: OAuthProviderName }): Promise<IdentityResult> =>
    deps.uow.run(async (repo, publish) => {
      const userId = cmd.actor.id
      const providers = await repo.listOAuthProviders(userId)
      if (!providers.includes(cmd.provider)) return err({ kind: 'not_found' })
      const { passwordHash } = await accountOf(repo, userId)
      if (!passwordHash && providers.length === 1) return err({ kind: 'forbidden', reason: 'last_sign_in_method' })
      const reauthed = requireReauth(cmd.actor, deps.clock.now())
      if (!reauthed.ok) return reauthed
      await repo.unlinkOAuthAccount(userId, cmd.provider)
      publish({ topic: 'emails', payload: { template: 'oauth_unlinked', userId, provider: cmd.provider } })
      return ok(undefined)
    })
