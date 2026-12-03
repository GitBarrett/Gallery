import { describe, expect, it } from 'vitest'
import { fixedClock } from '../../../../tests/fakes/fixed-clock'
import { getAdminSettings, updateAdminSetting, type AdminSettingsRepository } from './admin-settings'

const clock = fixedClock('2026-11-24T12:05:00Z')
const recentReauth = new Date('2026-11-24T12:02:00Z')

function makeRepo() {
  const store = new Map<string, unknown>([['features.inviteOnly', true]])
  const audits: Array<{ actorId: string; action: string; targetId: string }> = []
  const repo: AdminSettingsRepository = {
    getValue: async (key) => (store.has(key) ? store.get(key) : null),
    upsertSetting: async ({ key, value, actorId, action }) => {
      store.set(key, value)
      audits.push({ actorId, action, targetId: key })
    },
    insertIfAbsent: async (key, value) => {
      if (!store.has(key)) store.set(key, value)
    },
  }
  return { repo, store, audits }
}

const admin = { id: 'a1', role: 'admin' as const, mfaVerified: true, reauthAt: recentReauth }

describe('admin settings (T-53b)', () => {
  it('US-56.1 US-56.2 requires admin+MFA+reauth, validates values, updates setting, and writes audit_log', async () => {
    const { repo, store, audits } = makeRepo()
    const read = async () => ({ 'features.inviteOnly': store.get('features.inviteOnly') }) as never

    expect(await getAdminSettings({ read })({ actor: { ...admin, role: 'moderator' } })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'role' },
    })

    const update = updateAdminSetting({ repo, clock })
    expect(await update({ actor: { ...admin, reauthAt: null }, key: 'features.inviteOnly', value: false })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'reauth_required' },
    })

    expect(
      await update({
        actor: admin,
        key: 'home.hero',
        value: { photoId: '0193a000-0000-7000-8000-0000000000a1', luminance: 0.9 },
      }),
    ).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'value', reason: 'hero_too_bright' },
    })

    expect(await update({ actor: admin, key: 'features.inviteOnly', value: false })).toEqual({
      ok: true,
      value: undefined,
    })
    expect(store.get('features.inviteOnly')).toBe(false)
    expect(audits).toEqual([{ actorId: 'a1', action: 'settings.update', targetId: 'features.inviteOnly' }])
  })

  it('records the first switch out of the invitation mode, never overwritten (Q111)', async () => {
    const { repo, store } = makeRepo()
    const update = updateAdminSetting({ repo, clock })
    await update({ actor: admin, key: 'features.inviteOnly', value: true })
    expect(store.has('waitlist.openedAt')).toBe(false)
    await update({ actor: admin, key: 'features.inviteOnly', value: false })
    expect(store.get('waitlist.openedAt')).toBe('2026-11-24T12:05:00.000Z')
    const later = updateAdminSetting({ repo, clock: fixedClock('2026-12-24T12:05:00Z') })
    const actor = { ...admin, reauthAt: new Date('2026-12-24T12:04:00Z') }
    await later({ actor, key: 'features.inviteOnly', value: true })
    await later({ actor, key: 'features.inviteOnly', value: false })
    expect(store.get('waitlist.openedAt')).toBe('2026-11-24T12:05:00.000Z')
    // Not editable from the admin
    expect(await update({ actor: admin, key: 'waitlist.openedAt', value: null })).toMatchObject({ ok: false })
  })
})
