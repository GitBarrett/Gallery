import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { AttemptCounter, RateLimitRule } from '../../../platform/rate-limiter'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import { matchTotp, normalizeRecoveryCode } from '../domain/totp'
import { hashToken, invalid, type IdentityError } from './email-tokens'
import { countTotpFailure, MFA_FAILURES } from './mfa'
import type { Actor, IdentityRepository, PasswordHasher, SecretBox } from './ports'

// Wrong passwords at reauthentication: 5 / 15 min per account, as at sign-in (08-securite.md § 8). Wrong codes count
// with the TOTP failures of the challenge, so reauthenticating never gives more attempts at the TOTP.
export const REAUTH_FAILURES: RateLimitRule = { name: 'reauth-failures', limit: 5, windowSeconds: 900 }

type Deps = {
  repo: IdentityRepository
  uow: UnitOfWork<IdentityRepository>
  hasher: PasswordHasher
  box: SecretBox
  limiter: AttemptCounter
  clock: Clock
}

export type ReauthCommand = { actor: Pick<Actor, 'id' | 'username'>; sessionId: string } & (
  { password: string } | { code: string }
)

async function passwordPasses(deps: Deps, userId: string, password: string): Promise<IdentityError | undefined> {
  const stored = await deps.repo.findPasswordHash(userId)
  if (!stored) return invalid('password', 'no_password')
  if ((await deps.hasher.verify(password, stored)).valid) return undefined
  await deps.limiter.consume(REAUTH_FAILURES, userId)
  return invalid('password', 'wrong')
}

async function codePasses(deps: Deps, actor: ReauthCommand['actor'], code: string, now: Date) {
  const mfa = await deps.repo.findMfa(actor.id)
  if (!mfa?.secretEnc || !mfa.enabledAt) return invalid('code', 'setup_required')
  const step = await matchTotp(await deps.box.open(mfa.secretEnc), code.trim(), now, mfa.lastStep)
  const passed =
    step !== null
      ? await deps.repo.useTotpStep(actor.id, step)
      : await deps.repo.useRecoveryCode(actor.id, await hashToken(normalizeRecoveryCode(code)), now)
  if (passed) return undefined
  await countTotpFailure(deps, actor)
  return invalid('code', 'wrong')
}

/**
 * Reauthenticates the current session with the account password or, for staff, a TOTP or recovery code:
 * `sessions.reauth_at = now`, which sensitive actions require within 5 min (US-55.4, 08-securite.md § 3).
 */
export const reauth =
  (deps: Deps) =>
  async (cmd: ReauthCommand): Promise<Result<void, IdentityError>> => {
    const limit = await deps.limiter.peek('code' in cmd ? MFA_FAILURES : REAUTH_FAILURES, cmd.actor.id)
    if (!limit.allowed) return err({ kind: 'rate_limited', retryAfterSeconds: limit.retryAfterSeconds })
    const now = deps.clock.now()
    const error =
      'code' in cmd
        ? await codePasses(deps, cmd.actor, cmd.code, now)
        : await passwordPasses(deps, cmd.actor.id, cmd.password)
    if (error) return err(error)
    await deps.repo.markReauthenticated(await hashToken(cmd.sessionId), now)
    return ok(undefined)
  }
