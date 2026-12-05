import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { IdGenerator } from '../../../platform/ids'
import { requireRole, type PolicyDenial } from '../domain/policies'
import { hashToken, newToken } from './email-tokens'
import type { Locale, Mailer } from './ports'

export const INVITE_TTL_MS = 14 * 86_400_000

export interface WaitlistRow {
  id: string
  email: string
  locale: Locale
  createdAt: Date
}

export interface AdminInvitesRepository {
  createInvite(invite: {
    id: string
    emailHmac: string
    tokenHash: string
    invitedBy: string
    expiresAt: Date
  }): Promise<void>
  listWaitlist(): Promise<WaitlistRow[]>
  takeWaitlistEntry(id: string): Promise<WaitlistRow | null>
  writeAudit(entry: {
    actorId: string
    action: string
    targetType: string
    targetId: string
    after: unknown
  }): Promise<void>
}

type AdminActor = { id: string; role: 'user' | 'moderator' | 'admin'; mfaVerified: boolean }
type Deps = {
  repo: AdminInvitesRepository
  mailer: Mailer
  clock: Clock
  ids: IdGenerator
  hmac: (value: string) => Promise<string>
  siteUrl: string
}

async function issueInvite(deps: Deps, actorId: string, email: string, locale: Locale) {
  const token = newToken()
  const now = deps.clock.now()
  const expiresAt = new Date(now.getTime() + INVITE_TTL_MS)
  const id = deps.ids.next()
  await deps.repo.createInvite({
    id,
    emailHmac: await deps.hmac(email.toLowerCase()),
    tokenHash: await hashToken(token),
    invitedBy: actorId,
    expiresAt,
  })
  await deps.repo.writeAudit({
    actorId,
    action: 'admin.invite',
    targetType: 'beta_invite',
    targetId: id,
    after: { locale, expiresAt: expiresAt.toISOString() },
  })
  const prefix = locale === 'fr' ? '/fr' : ''
  const link = `${deps.siteUrl}${prefix}/signup?invite=${token}`
  await deps.mailer.send({
    to: email,
    subject: locale === 'fr' ? 'Votre invitation Legendary Shots' : 'Your Legendary Shots invitation',
    text:
      locale === 'fr'
        ? `Bonjour,\n\nVoici votre lien d'invitation (valable 14 jours, usage unique) :\n${link}`
        : `Hello,\n\nHere is your single-use invitation link (valid for 14 days):\n${link}`,
    button: locale === 'fr' ? 'Créer mon compte' : 'Create my account',
    locale,
  })
  return { id, expiresAt }
}

export const sendBetaInvite =
  (deps: Deps) =>
  async (cmd: {
    actor: AdminActor
    email: string
    locale: Locale
  }): Promise<Result<{ id: string; expiresAt: Date }, PolicyDenial>> => {
    const allowed = requireRole(cmd.actor, 'admin')
    if (!allowed.ok) return allowed
    return ok(await issueInvite(deps, cmd.actor.id, cmd.email, cmd.locale))
  }

export const listWaitlist =
  (deps: { repo: AdminInvitesRepository }) =>
  async (cmd: { actor: Pick<AdminActor, 'role' | 'mfaVerified'> }): Promise<Result<WaitlistRow[], PolicyDenial>> => {
    const allowed = requireRole(cmd.actor, 'admin')
    if (!allowed.ok) return allowed
    return ok(await deps.repo.listWaitlist())
  }

export const promoteWaitlistEntry =
  (deps: Deps) =>
  async (cmd: { actor: AdminActor; id: string }): Promise<Result<{ id: string; expiresAt: Date }, PolicyDenial>> => {
    const allowed = requireRole(cmd.actor, 'admin')
    if (!allowed.ok) return allowed
    const entry = await deps.repo.takeWaitlistEntry(cmd.id)
    if (!entry) return err({ kind: 'not_found' })
    return ok(await issueInvite(deps, cmd.actor.id, entry.email, entry.locale))
  }
