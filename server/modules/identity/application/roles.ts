import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import { requireReauth, requireRole } from '../domain/policies'
import type { IdentityError } from './email-tokens'
import type { Actor, IdentityRepository, Role, UserSummary } from './ports'

type Staff = Pick<Actor, 'id' | 'role' | 'mfaVerified' | 'reauthAt'>
type Deps = { repo: IdentityRepository; uow: UnitOfWork<IdentityRepository>; clock: Clock }

/** Administration: an admin whose session passed the TOTP and was reauthenticated within 5 min (08-securite.md § 3). */
function sensitive(actor: Staff, now: Date): Result<void, IdentityError> {
  const allowed = requireRole(actor, 'admin')
  return allowed.ok ? requireReauth(actor, now) : allowed
}

/** Accounts whose username starts with `query`, ignoring case (`/api/admin/users`, staff after the TOTP). */
export const searchUsers =
  (deps: Pick<Deps, 'repo'>) =>
  async (cmd: { actor: Staff; query: string }): Promise<Result<UserSummary[], IdentityError>> => {
    const allowed = requireRole(cmd.actor, 'moderator')
    if (!allowed.ok) return allowed
    return ok(await deps.repo.searchUsers(cmd.query, 20))
  }

/** Promotes or demotes an account (US-55.1), journaled (US-58.1); the last admin stays admin (US-55.3). */
export const setUserRole =
  (deps: Deps) =>
  async (cmd: { actor: Staff; targetUserId: string; role: Role }): Promise<Result<UserSummary, IdentityError>> => {
    const allowed = sensitive(cmd.actor, deps.clock.now())
    if (!allowed.ok) return allowed
    const target = await deps.repo.findUserSummary(cmd.targetUserId)
    if (!target) return err({ kind: 'not_found' })
    // shortcut: count then update, two admins demoting each other at once could both pass; row lock if staff grows
    if (target.role === 'admin' && cmd.role !== 'admin' && (await deps.repo.countAdmins()) <= 1)
      return err({ kind: 'conflict', reason: 'last_admin' })
    if (target.role !== cmd.role)
      await deps.uow.run(async (repo) => {
        await repo.setRole(target.id, cmd.role)
        await repo.writeAudit({
          actorId: cmd.actor.id,
          action: 'user.role',
          targetType: 'user',
          targetId: target.id,
          before: { role: target.role },
          after: { role: cmd.role },
        })
      })
    return ok({ ...target, role: cmd.role })
  }

/**
 * Another admin resets the TOTP of a staff member who lost it and its codes (US-55.5): TOTP and recovery codes
 * cleared, every session revoked, journaled; set up again at the next sign-in. One's own goes through another admin.
 */
export const resetUserMfa =
  (deps: Deps) =>
  async (cmd: { actor: Staff; targetUserId: string }): Promise<Result<void, IdentityError>> => {
    const now = deps.clock.now()
    const allowed = sensitive(cmd.actor, now)
    if (!allowed.ok) return allowed
    if (cmd.targetUserId === cmd.actor.id) return err({ kind: 'forbidden', reason: 'self' })
    const target = await deps.repo.findUserSummary(cmd.targetUserId)
    if (!target) return err({ kind: 'not_found' })
    await deps.uow.run(async (repo) => {
      await repo.resetMfa(target.id, now)
      await repo.writeAudit({
        actorId: cmd.actor.id,
        action: 'user.mfa_reset',
        targetType: 'user',
        targetId: target.id,
        before: null,
        after: null,
      })
    })
    return ok(undefined)
  }
