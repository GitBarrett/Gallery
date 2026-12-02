import { err, ok } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import { requireReauth } from '../domain/policies'
import { hashToken, invalid, type IdentityResult } from './email-tokens'
import type { Actor, IdentityRepository } from './ports'

/**
 * Deletion of the signed-in member's account (US-09.1), after a reauthentication of less than 5 min (08-securite.md
 * § 3: the password, or a new OAuth sign-in). The account is then pending deletion: out of every public list (US-09.3)
 * and unable to sign in. Every session ends, and an email carries the cancel link. The purge comes 30 days later (T-55b).
 */
export const requestAccountDeletion =
  (deps: { uow: UnitOfWork<IdentityRepository>; clock: Clock }) =>
  async (cmd: { actor: Pick<Actor, 'id' | 'reauthAt'> }): Promise<IdentityResult> => {
    const now = deps.clock.now()
    const reauthed = requireReauth(cmd.actor, now)
    if (!reauthed.ok) return reauthed
    return deps.uow.run(async (repo, publish) => {
      await repo.requestDeletion(cmd.actor.id, now)
      publish({ topic: 'emails', payload: { template: 'deletion_cancel', userId: cmd.actor.id } })
      return ok(undefined)
    })
  }

/**
 * Cancel link of a deletion (US-09.4), open to visitors: the token alone designates the account, once. The account is
 * active again with everything it had; the member signs in again. Signs nobody in.
 */
export const cancelAccountDeletion =
  (deps: { uow: UnitOfWork<IdentityRepository>; clock: Clock }) =>
  async (cmd: { token: string }): Promise<IdentityResult> => {
    const tokenHash = await hashToken(cmd.token)
    const now = deps.clock.now()
    return deps.uow.run(async (repo) => {
      const token = await repo.findEmailToken(tokenHash, 'deletion_cancel')
      if (!token || token.usedAt) return err(invalid('token', 'invalid'))
      if (token.expiresAt <= now) return err(invalid('token', 'expired'))
      // A banned or already purged account is not restored by an old link
      if (!(await repo.cancelDeletion(token.userId))) return err(invalid('token', 'invalid'))
      if (!(await repo.useEmailToken(token.id, now))) return err(invalid('token', 'invalid'))
      return ok(undefined)
    })
  }
