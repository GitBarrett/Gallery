import { SUSPENSION_DAYS, type ModerationRule, type Sanction } from '../../../../shared/domain/moderation'
import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import { emailIdentity, oauthIdentity, requireReauth, requireRole, type Actor, type Fingerprint } from '../../identity'
import type { ModerationQueueRepository } from './ports'
import type { ModerationError } from './reports'

const DAY_MS = 86_400_000
type Moderator = Pick<Actor, 'id' | 'role' | 'mfaVerified'>
type Deps = { uow: UnitOfWork<ModerationQueueRepository>; clock: Clock }

/** Accounts a sanction no longer reaches: banned (T-52b) or being deleted. */
const ENDED = new Set(['banned', 'pending_deletion'])

/**
 * A warning or a suspension of 1 to 90 days (US-53.1): kept in the account's history and the audit_log, the profile's
 * reports closed, the member told the reason, the rule, the end and the appeal. A suspended account reads and keeps
 * its own account, but no longer posts, likes, comments or takes part (`notSanctioned`, US-53.2) until the end.
 */
export const sanctionAccount =
  (deps: Deps) =>
  async (cmd: {
    actor: Moderator
    userId: string
    type: Sanction
    days?: number
    reason: string
    rule: ModerationRule
  }): Promise<Result<void, ModerationError>> => {
    const allowed = requireRole(cmd.actor, 'moderator')
    if (!allowed.ok) return allowed
    const days = cmd.days ?? 0
    if (
      cmd.type === 'suspension' &&
      !(Number.isInteger(days) && days >= SUSPENSION_DAYS.min && days <= SUSPENSION_DAYS.max)
    )
      return err({ kind: 'invalid', field: 'days', reason: 'range' })
    const now = deps.clock.now()
    const endsAt = cmd.type === 'suspension' ? new Date(now.getTime() + days * DAY_MS) : null
    return deps.uow.run<Result<void, ModerationError>>(async (repo, publish) => {
      const account = await repo.findTarget('profile', cmd.userId)
      if (!account) return err({ kind: 'not_found' })
      if (ENDED.has(account.status)) return err({ kind: 'conflict', reason: 'account_ended' })
      const { type, reason, rule } = cmd
      await repo.recordSanction({ userId: cmd.userId, type, endsAt, reason, rule, moderatorId: cmd.actor.id })
      if (endsAt) await repo.suspendAccount(cmd.userId, endsAt)
      await repo.resolveReports('profile', cmd.userId, now)
      await repo.writeAudit({
        actorId: cmd.actor.id,
        action: `sanction.${type}`,
        targetType: 'profile',
        targetId: cmd.userId,
        before: { status: account.status },
        after: { type, endsAt: endsAt?.toISOString() ?? null, reason, rule },
      })
      publish({
        topic: 'notifications',
        payload: {
          type: 'moderation',
          userId: cmd.userId,
          outcome: type === 'warning' ? 'warned' : 'suspended',
          ...(endsAt ? { until: endsAt.toISOString() } : {}),
          reason,
          rule,
          automated: false,
        },
      })
      return ok(undefined)
    })
  }

/** A suspension lifted before its end by a moderator (US-53.1): journaled, the member told. */
export const liftSuspension =
  (deps: Deps) =>
  async (cmd: { actor: Moderator; userId: string; reason: string }): Promise<Result<void, ModerationError>> => {
    const allowed = requireRole(cmd.actor, 'moderator')
    if (!allowed.ok) return allowed
    const now = deps.clock.now()
    return deps.uow.run<Result<void, ModerationError>>(async (repo, publish) => {
      const account = await repo.findTarget('profile', cmd.userId)
      if (!account) return err({ kind: 'not_found' })
      if (account.status !== 'suspended') return err({ kind: 'conflict', reason: 'not_suspended' })
      await repo.liftSuspension(cmd.userId, now, cmd.actor.id)
      await repo.writeAudit({
        actorId: cmd.actor.id,
        action: 'sanction.lifted',
        targetType: 'profile',
        targetId: cmd.userId,
        before: { status: 'suspended' },
        after: { status: 'active', reason: cmd.reason },
      })
      publish({
        topic: 'notifications',
        payload: {
          type: 'moderation',
          userId: cmd.userId,
          outcome: 'suspension_lifted',
          reason: cmd.reason,
          automated: false,
        },
      })
      return ok(undefined)
    })
  }

/** How long the fingerprints of a banned account block signing up again (US-53.5, 03 § banned_identities). */
const BANNED_IDENTITY_MS = 365 * DAY_MS
type Admin = Pick<Actor, 'id' | 'role' | 'mfaVerified' | 'reauthAt'>

/** A ban is an admin's, after the TOTP and a reauthentication within 5 min (US-53.4, 08-securite.md § 3). */
function adminReauthenticated(actor: Admin, now: Date): Result<void, ModerationError> {
  const allowed = requireRole(actor, 'admin')
  return allowed.ok ? requireReauth(actor, now) : allowed
}

/**
 * A ban (US-53.3, US-53.4, US-53.5): the account ended and its sessions revoked, its captures and comments out of
 * every list by its status, the fingerprints of its email and OAuth identities kept a year against signing up again;
 * journaled, the member told by email (no more Quest log for them), the profile's reports closed.
 */
export const banAccount =
  (deps: Deps & { fingerprint: Fingerprint }) =>
  async (cmd: {
    actor: Admin
    userId: string
    reason: string
    rule: ModerationRule
  }): Promise<Result<void, ModerationError>> => {
    const now = deps.clock.now()
    const allowed = adminReauthenticated(cmd.actor, now)
    if (!allowed.ok) return allowed
    return deps.uow.run<Result<void, ModerationError>>(async (repo, publish) => {
      const account = await repo.findTarget('profile', cmd.userId)
      if (!account) return err({ kind: 'not_found' })
      if (ENDED.has(account.status)) return err({ kind: 'conflict', reason: 'account_ended' })
      if (cmd.userId === cmd.actor.id) return err({ kind: 'conflict', reason: 'self' })
      const { reason, rule } = cmd
      const id = await repo.recordSanction({
        userId: cmd.userId,
        type: 'ban',
        endsAt: null,
        reason,
        rule,
        moderatorId: cmd.actor.id,
      })
      const { email, oauth } = await repo.accountIdentities(cmd.userId)
      await repo.recordBannedIdentity({
        emailHmac: email ? await deps.fingerprint(emailIdentity(email)) : null,
        oauthSubjectHmacs: await Promise.all(oauth.map((o) => deps.fingerprint(oauthIdentity(o.provider, o.subject)))),
        reasonRef: id,
        expiresAt: new Date(now.getTime() + BANNED_IDENTITY_MS),
      })
      await repo.banAccount(cmd.userId, now)
      await repo.resolveReports('profile', cmd.userId, now)
      await repo.writeAudit({
        actorId: cmd.actor.id,
        action: 'sanction.ban',
        targetType: 'profile',
        targetId: cmd.userId,
        before: { status: account.status },
        after: { status: 'banned', reason, rule },
      })
      publish({ topic: 'emails', payload: { template: 'account_banned', userId: cmd.userId, reason } })
      return ok(undefined)
    })
  }

/** A ban lifted by an admin (US-53.4): the account active again, its fingerprints removed; journaled and told. */
export const liftBan =
  (deps: Deps) =>
  async (cmd: { actor: Admin; userId: string; reason: string }): Promise<Result<void, ModerationError>> => {
    const now = deps.clock.now()
    const allowed = adminReauthenticated(cmd.actor, now)
    if (!allowed.ok) return allowed
    return deps.uow.run<Result<void, ModerationError>>(async (repo, publish) => {
      const account = await repo.findTarget('profile', cmd.userId)
      if (!account) return err({ kind: 'not_found' })
      if (account.status !== 'banned') return err({ kind: 'conflict', reason: 'not_banned' })
      await repo.liftBan(cmd.userId, now, cmd.actor.id)
      await repo.writeAudit({
        actorId: cmd.actor.id,
        action: 'sanction.ban_lifted',
        targetType: 'profile',
        targetId: cmd.userId,
        before: { status: 'banned' },
        after: { status: 'active', reason: cmd.reason },
      })
      publish({
        topic: 'notifications',
        payload: {
          type: 'moderation',
          userId: cmd.userId,
          outcome: 'ban_lifted',
          reason: cmd.reason,
          automated: false,
        },
      })
      return ok(undefined)
    })
  }
