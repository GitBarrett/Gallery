import { describe, expect, it, vi } from 'vitest'
import { fixedClock } from '../../../../tests/fakes/fixed-clock'
import { inMemoryIdentityRepository } from '../../../../tests/fakes/in-memory-identity-repository'
import { inMemoryRateLimiter } from '../../../../tests/fakes/in-memory-rate-limiter'
import { inMemoryUnitOfWork } from '../../../../tests/fakes/in-memory-unit-of-work'
import { hashToken } from './email-tokens'
import { signup, TERMS_VERSION } from './signup'

const clock = fixedClock('2026-11-22T12:00:00Z')

function setup({ inviteOnly = false } = {}) {
  const { repo, users, invites, banned, auditLogs } = inMemoryIdentityRepository()
  const { uow, sent } = inMemoryUnitOfWork(repo)
  const hasher = { hash: vi.fn(async (p: string) => `hashed:${p}`), verify: vi.fn() }
  let n = 0
  const run = signup({
    uow,
    hasher,
    human: { verify: async (token) => token === 'human' },
    breaches: { isBreached: async (p) => p === 'password1234' },
    limiter: inMemoryRateLimiter(clock),
    ids: { next: () => `user-${++n}` },
    clock,
    inviteOnly: async () => inviteOnly,
    fingerprint: async (value) => `fp:${value}`,
  })
  return { run, users, sent, hasher, invites, repo, banned, auditLogs }
}

const body = {
  email: 'ash@example.com',
  username: 'Ash_Barrett',
  password: 'correct horse battery',
  termsAccepted: true as const,
  turnstileToken: 'human',
  locale: 'fr' as const,
  ip: '203.0.113.7',
}

describe('signup', () => {
  it('US-01.1 creates an unverified account with the accepted Terms and sends the verification email', async () => {
    const { run, users, sent } = setup()
    expect(await run(body)).toEqual({ ok: true, value: undefined })
    expect(users).toEqual([
      {
        id: 'user-1',
        email: 'ash@example.com',
        username: 'Ash_Barrett',
        passwordHash: 'hashed:correct horse battery',
        locale: 'fr',
        termsAcceptedAt: clock.now(),
        termsVersion: TERMS_VERSION,
        emailVerifiedAt: null,
        role: 'user',
        status: 'active',
      },
    ])
    expect(sent()).toEqual([{ topic: 'emails', payload: { template: 'verify', userId: 'user-1' } }])
  })

  it('T-57r records the date of the consent to announcement emails, none when not ticked', async () => {
    const { run, users } = setup()
    await run({ ...body, announcements: true })
    await run({ ...body, email: 'ysolde@example.com', username: 'Ysolde' })
    expect(users.map((u) => u.announcementsAcceptedAt)).toEqual([clock.now(), undefined])
  })

  it('US-01.2 answers the same for a used email and tells its owner an account exists', async () => {
    const { run, users, sent, hasher } = setup()
    await run(body)
    const again = await run({ ...body, email: 'ASH@example.com', username: 'Other', ip: '198.51.100.1' })
    expect(again).toEqual({ ok: true, value: undefined })
    expect(users).toHaveLength(1)
    expect(sent()[1]).toEqual({ topic: 'emails', payload: { template: 'account_exists', userId: 'user-1' } })
    expect(hasher.hash).toHaveBeenCalledTimes(2) // same work, hence same response time
  })

  it('US-01.3 refuses a password found in a known breach, with an explicit reason', async () => {
    const { run, users } = setup()
    expect(await run({ ...body, password: 'password1234' })).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'password', reason: 'breached' },
    })
    expect(users).toEqual([])
  })

  it('US-01.6 refuses a sign-up whose Turnstile check fails', async () => {
    const { run, users } = setup()
    expect(await run({ ...body, turnstileToken: 'bot' })).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'turnstileToken', reason: 'failed' },
    })
    expect(users).toEqual([])
  })

  it('allows 3 sign-ups per hour and per IP', async () => {
    const { run } = setup()
    for (const name of ['Ash1', 'Ash2', 'Ash3']) await run({ ...body, email: `${name}@example.com`, username: name })
    expect(await run({ ...body, email: 'ash4@example.com', username: 'Ash4' })).toEqual({
      ok: false,
      error: { kind: 'rate_limited', retryAfterSeconds: 3600 },
    })
  })

  it('refuses an invalid username or password with the rule broken', async () => {
    const { run } = setup()
    expect(await run({ ...body, username: 'admin' })).toMatchObject({
      error: { field: 'username', reason: 'reserved' },
    })
    expect(await run({ ...body, password: 'short' })).toMatchObject({
      error: { field: 'password', reason: 'too_short' },
    })
  })

  it('reports a username already taken, in any case, even when the email is used too', async () => {
    const { run } = setup()
    await run(body)
    expect(await run({ ...body, email: 'other@example.com', username: 'ASH_barrett' })).toEqual({
      ok: false,
      error: { kind: 'taken', field: 'username' },
    })
    expect(await run({ ...body, username: 'ash_barrett' })).toMatchObject({ error: { kind: 'taken' } })
  })

  describe('invite-only beta', () => {
    const inviteRequired = { ok: false, error: { kind: 'invite_required' } }
    const invite = async (repo: ReturnType<typeof setup>['repo'], token: string, expiresAt = '2026-12-06T12:00:00Z') =>
      repo.createInvite({
        id: `invite-${token}`,
        emailHmac: 'hmac',
        tokenHash: await hashToken(token),
        invitedBy: null,
        expiresAt: new Date(expiresAt),
      })

    it('US-56.4 refuses a sign-up without invitation with the same answer for a new or a used email', async () => {
      const { run, users, repo } = setup({ inviteOnly: true })
      await invite(repo, 'first')
      await run({ ...body, inviteToken: 'first' })
      expect(await run({ ...body, email: 'new@example.com', username: 'Newcomer' })).toEqual(inviteRequired)
      expect(await run({ ...body, username: 'Newcomer' })).toEqual(inviteRequired)
      expect(users).toHaveLength(1)
    })

    it('US-56.4 refuses an unknown, expired or used invitation', async () => {
      const { run, repo } = setup({ inviteOnly: true })
      await invite(repo, 'old', '2026-11-22T12:00:00Z')
      await invite(repo, 'once')
      expect(await run({ ...body, inviteToken: 'unknown' })).toEqual(inviteRequired)
      expect(await run({ ...body, inviteToken: 'old' })).toEqual(inviteRequired)
      expect(await run({ ...body, inviteToken: 'once' })).toEqual({ ok: true, value: undefined })
      const other = { ...body, email: 'bee@example.com', username: 'Bee', inviteToken: 'once', ip: '198.51.100.1' }
      expect(await run(other)).toEqual(inviteRequired)
    })

    it('US-56.4 signs up with a valid invitation and uses it', async () => {
      const { run, users, invites, repo } = setup({ inviteOnly: true })
      await invite(repo, 'welcome')
      expect(await run({ ...body, inviteToken: 'welcome' })).toEqual({ ok: true, value: undefined })
      expect(users).toHaveLength(1)
      expect(invites[0]?.usedAt).toEqual(clock.now())
    })

    it('cancels the account when its invitation was used concurrently', async () => {
      const { run, repo } = setup({ inviteOnly: true })
      await invite(repo, 'race')
      repo.useInvite = async () => false
      expect(await run({ ...body, inviteToken: 'race' })).toEqual(inviteRequired)
    })

    it('keeps the invitation sent with a used email unused', async () => {
      const { run, invites, repo } = setup({ inviteOnly: true })
      await invite(repo, 'first')
      await invite(repo, 'second')
      await run({ ...body, inviteToken: 'first' })
      expect(await run({ ...body, username: 'Other', inviteToken: 'second' })).toEqual({ ok: true, value: undefined })
      expect(invites[1]?.usedAt).toBeNull()
    })

    it('ignores the invitation once the beta is over', async () => {
      const { run } = setup()
      expect(await run({ ...body, inviteToken: 'unknown' })).toEqual({ ok: true, value: undefined })
    })
  })

  it('US-53.5 refuses the email of a banned account like a used one, journals the fingerprint only', async () => {
    const { run, users, sent, banned, auditLogs } = setup()
    banned.push({ fingerprints: ['fp:email:ash@example.com'], expiresAt: new Date('2027-12-01T00:00:00Z') })
    expect(await run({ ...body, email: 'Ash@Example.com' })).toEqual({ ok: true, value: undefined })
    expect(users).toEqual([])
    expect(sent()).toEqual([])
    expect(auditLogs).toMatchObject([{ action: 'signup.refused_banned', targetId: 'fp:email:ash@example.com' }])
  })
})
