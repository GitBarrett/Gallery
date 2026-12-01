import { describe, expect, it } from 'vitest'
import { fixedClock } from '../../../../tests/fakes/fixed-clock'
import { inMemoryIdentityRepository } from '../../../../tests/fakes/in-memory-identity-repository'
import { inMemoryRateLimiter } from '../../../../tests/fakes/in-memory-rate-limiter'
import { inMemoryUnitOfWork } from '../../../../tests/fakes/in-memory-unit-of-work'
import { totpAt } from '../domain/totp'
import { MFA_FAILURES } from './mfa'
import { reauth } from './reauth'
import { resolveSession, startSession } from './sessions'

const clock = fixedClock('2026-11-24T12:00:00Z')
const step = Math.floor(clock.now().getTime() / 30_000)
const SECRET = 'JBSWY3DPEHPK3PXP'
const actor = { id: 'ash', username: 'Ash_Barrett' }
const wrongCode = { ok: false, error: { kind: 'invalid', field: 'code', reason: 'wrong' } }

const hasher = {
  hash: async (p: string) => `h:${p}`,
  verify: async (p: string, stored: string) => ({ valid: stored === `h:${p}`, needsRehash: false }),
}

async function setup(opts: { role?: 'user' | 'moderator' | 'admin'; passwordHash?: string | null } = {}) {
  const fake = inMemoryIdentityRepository()
  for (const [id, username] of [
    ['ash', 'Ash_Barrett'],
    ['thrall', 'Thrall'],
  ] as const)
    await fake.repo.createUser({
      id,
      email: `${id}@example.com`,
      username,
      passwordHash: opts.passwordHash === undefined ? 'h:secret passphrase' : opts.passwordHash,
      locale: 'en',
      termsAcceptedAt: clock.now(),
      termsVersion: 'v',
    })
  fake.users[0]!.role = opts.role ?? 'user'
  fake.users[1]!.role = 'admin'
  const sessionId = await startSession(fake.repo, clock.now(), { userId: 'ash' })
  const { uow, sent } = inMemoryUnitOfWork(fake.repo)
  const limiter = inMemoryRateLimiter(clock)
  const run = reauth({
    repo: fake.repo,
    uow,
    hasher,
    box: { seal: async (s) => `sealed:${s}`, open: async (s) => s.slice(7) },
    limiter,
    clock,
  })
  const resolve = () => resolveSession({ repo: fake.repo, clock })({ sessionId })
  const enroll = async () => {
    await fake.repo.setPendingMfa('ash', `sealed:${SECRET}`)
    await fake.repo.enableMfa('ash', { at: clock.now(), step: step - 1, codeHashes: [] })
  }
  return { sessionId, run, resolve, enroll, limiter, sent }
}

describe('reauth', () => {
  it('US-55.4 marks the session reauthenticated after a valid password', async () => {
    const { sessionId, run, resolve } = await setup()
    expect((await resolve())?.actor.reauthAt).toBeNull()
    expect(await run({ actor, sessionId, password: 'secret passphrase' })).toEqual({ ok: true, value: undefined })
    expect((await resolve())?.actor.reauthAt).toEqual(clock.now())
  })

  it('US-55.4 refuses a wrong password or an account without one, and blocks after 5 failures', async () => {
    const { sessionId, run, resolve } = await setup()
    for (let i = 0; i < 5; i++)
      expect(await run({ actor, sessionId, password: 'wrong' })).toEqual({
        ok: false,
        error: { kind: 'invalid', field: 'password', reason: 'wrong' },
      })
    expect(await run({ actor, sessionId, password: 'secret passphrase' })).toMatchObject({
      ok: false,
      error: { kind: 'rate_limited' },
    })
    expect((await resolve())?.actor.reauthAt).toBeNull()

    const oauthOnly = await setup({ passwordHash: null })
    expect(await oauthOnly.run({ actor, sessionId: oauthOnly.sessionId, password: 'any' })).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'password', reason: 'no_password' },
    })
  })

  it('US-55.4 marks a staff session reauthenticated with a valid TOTP code, a code is used once', async () => {
    const { sessionId, run, resolve, enroll } = await setup({ role: 'admin', passwordHash: null })
    await enroll()
    const code = await totpAt(SECRET, step)
    expect(await run({ actor, sessionId, code })).toEqual({ ok: true, value: undefined })
    expect((await resolve())?.actor.reauthAt).toEqual(clock.now())
    expect(await run({ actor, sessionId, code })).toEqual(wrongCode)
  })

  it('US-55.2 wrong codes count with the TOTP failures: the 5th blocks the TOTP and alerts the admins', async () => {
    const { sessionId, run, enroll, limiter, sent } = await setup({ role: 'moderator' })
    await enroll()
    for (let i = 0; i < 5; i++) expect(await run({ actor, sessionId, code: '000000' })).toEqual(wrongCode)
    expect((await limiter.peek(MFA_FAILURES, 'ash')).allowed).toBe(false)
    expect(sent()).toEqual([
      { topic: 'emails', payload: { template: 'mfa_locked', userId: 'thrall', lockedUsername: 'Ash_Barrett' } },
    ])
    expect(await run({ actor, sessionId, code: await totpAt(SECRET, step) })).toMatchObject({
      ok: false,
      error: { kind: 'rate_limited' },
    })
  })
})
