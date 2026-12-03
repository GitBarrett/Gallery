import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import { requireReauth, requireRole, type PolicyDenial } from '../../identity'
import { validateSetting, type SiteSettings } from '../domain/settings'

type AdminActor = { id: string; role: 'user' | 'moderator' | 'admin'; mfaVerified: boolean; reauthAt?: Date | null }
export type SettingsError = PolicyDenial | { kind: 'invalid'; field: 'value'; reason: string }

export interface AdminSettingsRepository {
  getValue(key: string): Promise<unknown>
  upsertSetting(cmd: {
    key: string
    value: unknown
    before: unknown
    actorId: string
    action: string
    now: Date
  }): Promise<void>
  /** Writes the row only when the key has none. */
  insertIfAbsent(key: string, value: unknown, now: Date): Promise<void>
}

export const getAdminSettings =
  (deps: { read: () => Promise<SiteSettings> }) =>
  async (cmd: { actor: Pick<AdminActor, 'role' | 'mfaVerified'> }): Promise<Result<SiteSettings, SettingsError>> => {
    const allowed = requireRole(cmd.actor, 'admin')
    if (!allowed.ok) return allowed
    return ok(await deps.read())
  }

export const updateAdminSetting =
  (deps: { repo: AdminSettingsRepository; clock: Clock }) =>
  async (cmd: { actor: AdminActor; key: string; value: unknown }): Promise<Result<void, SettingsError>> => {
    const allowed = requireRole(cmd.actor, 'admin')
    if (!allowed.ok) return allowed
    const now = deps.clock.now()
    const reauthed = requireReauth(cmd.actor, now)
    if (!reauthed.ok) return reauthed

    const checked = validateSetting(cmd.key, cmd.value)
    if (!checked.ok) return err({ kind: 'invalid', field: 'value', reason: checked.error })

    const before = await deps.repo.getValue(cmd.key)
    await deps.repo.upsertSetting({
      key: cmd.key,
      value: checked.value,
      before,
      actorId: cmd.actor.id,
      action: 'settings.update',
      now,
    })
    // Q111: the first switch out of the invitation mode starts the 3 months of the waitlist, never overwritten
    if (cmd.key === 'features.inviteOnly' && checked.value === false)
      await deps.repo.insertIfAbsent('waitlist.openedAt', now.toISOString(), now)
    return ok(undefined)
  }
