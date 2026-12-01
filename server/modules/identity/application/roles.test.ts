import { describe, expect, it } from 'vitest'
import { fixedClock } from '../../../../tests/fakes/fixed-clock'
import { inMemoryIdentityRepository } from '../../../../tests/fakes/in-memory-identity-repository'
import { inMemoryUnitOfWork } from '../../../../tests/fakes/in-memory-unit-of-work'
import { resetUserMfa, searchUsers, setUserRole } from './roles'
import { startSession } from './sessions'

const clock = fixedClock('2026-11-24T12:05:00Z')
const fresh = new Date('2026-11-24T12:01:00Z')
const admin = { id: 'thrall', role: 'admin' as const, mfaVerified: true, reauthAt: fresh }

async function setup() {
  const fake = inMemoryIdentityRepository()
  for (const [id, username, role] of [
    ['thrall', 'Thrall', 'admin'],
    ['jaina', 'Jaina', 'moderator'],
    ['ash', 'Ash_Barrett', 'user'],
  ] as const) {
    await fake.repo.createUser({
      id,
      email: `${id}@example.com`,
      username,
      passwordHash: 'h',
      locale: 'en',
      termsAcceptedAt: clock.now(),
      termsVersion: 'v',
    })
    fake.users.find((u) => u.id === id)!.role = role
  }
  const deps = { repo: fake.repo, uow: inMemoryUnitOfWork(fake.repo).uow, clock }
  return {
    fake,
    search: searchUsers(deps),
    setRole: setUserRole(deps),
    resetMfa: resetUserMfa(deps),
  }
}

describe('roles', () => {
  it('US-55.1 US-58.1 promotes a member to moderator and journals it; the same role writes nothing', async () => {
    const { fake, setRole } = await setup()
    expect(await setRole({ actor: admin, targetUserId: 'ash', role: 'moderator' })).toEqual({
      ok: true,
      value: { id: 'ash', username: 'Ash_Barrett', role: 'moderator', status: 'active' },
    })
    expect(fake.users.find((u) => u.id === 'ash')!.role).toBe('moderator')
    await setRole({ actor: admin, targetUserId: 'ash', role: 'moderator' })
    expect(fake.auditLogs).toEqual([
      {
        actorId: 'thrall',
        action: 'user.role',
        targetType: 'user',
        targetId: 'ash',
        before: { role: 'user' },
        after: { role: 'moderator' },
      },
    ])
  })

  it('US-55.1 US-55.4 needs an admin past the TOTP and reauthenticated within 5 min', async () => {
    const { fake, setRole } = await setup()
    const cmd = { targetUserId: 'ash', role: 'moderator' } as const
    const refused = (reason: string) => ({ ok: false, error: { kind: 'forbidden', reason } })
    expect(await setRole({ ...cmd, actor: { ...admin, id: 'jaina', role: 'moderator' } })).toEqual(refused('role'))
    expect(await setRole({ ...cmd, actor: { ...admin, mfaVerified: false } })).toEqual(refused('mfa_required'))
    expect(await setRole({ ...cmd, actor: { ...admin, reauthAt: new Date('2026-11-24T12:00:00Z') } })).toEqual(
      refused('reauth_required'),
    )
    expect(await setRole({ ...cmd, actor: { ...admin, reauthAt: null } })).toEqual(refused('reauth_required'))
    expect(await setRole({ ...cmd, actor: admin, targetUserId: 'nobody' })).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
    expect(fake.auditLogs).toEqual([])
  })

  it('US-55.3 refuses to demote the last admin, allows it when another admin remains', async () => {
    const { fake, setRole } = await setup()
    expect(await setRole({ actor: admin, targetUserId: 'thrall', role: 'moderator' })).toEqual({
      ok: false,
      error: { kind: 'conflict', reason: 'last_admin' },
    })
    await setRole({ actor: admin, targetUserId: 'jaina', role: 'admin' })
    expect(await setRole({ actor: admin, targetUserId: 'thrall', role: 'user' })).toMatchObject({ ok: true })
    expect(fake.users.find((u) => u.id === 'thrall')!.role).toBe('user')
  })

  it('US-55.5 US-58.1 another admin resets a staff TOTP: codes cleared, sessions revoked, journaled', async () => {
    const { fake, resetMfa } = await setup()
    await fake.repo.setPendingMfa('jaina', 'sealed')
    await fake.repo.enableMfa('jaina', { at: clock.now(), step: 1, codeHashes: ['h1'] })
    await startSession(fake.repo, clock.now(), { userId: 'jaina' })
    expect(await resetMfa({ actor: admin, targetUserId: 'jaina' })).toEqual({ ok: true, value: undefined })
    expect(await fake.repo.findMfa('jaina')).toEqual({ secretEnc: null, enabledAt: null, lastStep: null })
    expect(fake.sessions.find((s) => s.userId === 'jaina')!.revokedAt).toEqual(clock.now())
    expect(fake.auditLogs).toMatchObject([{ actorId: 'thrall', action: 'user.mfa_reset', targetId: 'jaina' }])
    expect(await resetMfa({ actor: admin, targetUserId: 'thrall' })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'self' },
    })
    expect(await resetMfa({ actor: { ...admin, reauthAt: null }, targetUserId: 'jaina' })).toMatchObject({
      ok: false,
      error: { reason: 'reauth_required' },
    })
  })

  it('US-55 staff past the TOTP find accounts by the start of their username, ignoring case', async () => {
    const { search } = await setup()
    const moderator = { ...admin, id: 'jaina', role: 'moderator' as const, reauthAt: null }
    expect(await search({ actor: moderator, query: 'ash_' })).toEqual({
      ok: true,
      value: [{ id: 'ash', username: 'Ash_Barrett', role: 'user', status: 'active' }],
    })
    expect(await search({ actor: { ...moderator, mfaVerified: false }, query: 'a' })).toMatchObject({
      ok: false,
      error: { reason: 'mfa_required' },
    })
    expect(await search({ actor: { ...moderator, role: 'user' }, query: 'a' })).toMatchObject({
      ok: false,
      error: { reason: 'role' },
    })
  })
})
