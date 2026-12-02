import { describe, expect, it } from 'vitest'
import { fixedClock } from '../../../../tests/fakes/fixed-clock'
import { inMemoryIdentityRepository } from '../../../../tests/fakes/in-memory-identity-repository'
import { inMemoryUnitOfWork } from '../../../../tests/fakes/in-memory-unit-of-work'
import { cancelAccountDeletion, requestAccountDeletion } from './account-deletion'
import { hashToken } from './email-tokens'

const clock = fixedClock('2026-12-02T12:00:00Z')
const minutesAgo = (n: number) => new Date(clock.now().getTime() - n * 60_000)

async function setup() {
  const fake = inMemoryIdentityRepository()
  const base = { locale: 'en' as const, termsAcceptedAt: clock.now(), termsVersion: 'v', passwordHash: 'h' }
  await fake.repo.createUser({ ...base, id: 'ash', email: 'ash@example.com', username: 'Ash_Barrett' })
  for (const idHash of ['phone', 'laptop'])
    await fake.repo.createSession({
      idHash,
      userId: 'ash',
      lastSeenAt: clock.now(),
      expiresAt: new Date('2026-12-30T00:00:00Z'),
      userAgentSummary: null,
    })
  const { uow, sent } = inMemoryUnitOfWork(fake.repo)
  const request = requestAccountDeletion({ uow, clock })
  const cancel = cancelAccountDeletion({ uow, clock })
  // The cancel link the `emails` consumer would mail
  const link = async (token = 'cancel-token', expiresAt = '2027-01-01T12:00:00Z') => {
    await fake.repo.createEmailToken({
      id: crypto.randomUUID(),
      userId: 'ash',
      type: 'deletion_cancel',
      tokenHash: await hashToken(token),
      expiresAt: new Date(expiresAt),
    })
    return token
  }
  const user = () => fake.users.find((u) => u.id === 'ash')!
  return { fake, request, cancel, link, sent, user }
}

describe('requestAccountDeletion', () => {
  it('US-09.1 asks a reauthentication within 5 min', async () => {
    const { request, user, sent } = await setup()
    for (const reauthAt of [null, minutesAgo(6)])
      expect(await request({ actor: { id: 'ash', reauthAt } })).toEqual({
        ok: false,
        error: { kind: 'forbidden', reason: 'reauth_required' },
      })
    expect(user().status).toBe('active')
    expect(sent()).toEqual([])
  })

  it('US-09.1 sets the account pending deletion, ends every session and mails the cancel link', async () => {
    const { request, user, sent, fake } = await setup()
    expect(await request({ actor: { id: 'ash', reauthAt: minutesAgo(1) } })).toEqual({ ok: true, value: undefined })
    expect(user()).toMatchObject({ status: 'pending_deletion', deletionRequestedAt: clock.now() })
    expect(fake.sessions.every((s) => s.revokedAt)).toBe(true)
    expect(sent()).toEqual([{ topic: 'emails', payload: { template: 'deletion_cancel', userId: 'ash' } }])
  })
})

describe('cancelAccountDeletion', () => {
  it('US-09.4 restores the account from the link, once', async () => {
    const { request, cancel, link, user } = await setup()
    await request({ actor: { id: 'ash', reauthAt: minutesAgo(1) } })
    const token = await link()
    expect(await cancel({ token })).toEqual({ ok: true, value: undefined })
    expect(user()).toMatchObject({ status: 'active', deletionRequestedAt: null })
    expect(await cancel({ token })).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'token', reason: 'invalid' },
    })
  })

  it('US-09.4 refuses an unknown or expired link, and an account no longer pending deletion', async () => {
    const { request, cancel, link, user } = await setup()
    expect(await cancel({ token: 'unknown' })).toMatchObject({ error: { reason: 'invalid' } })
    await request({ actor: { id: 'ash', reauthAt: minutesAgo(1) } })
    const old = await link('old', '2026-12-01T00:00:00Z')
    expect(await cancel({ token: old })).toMatchObject({ error: { reason: 'expired' } })
    user().status = 'banned'
    expect(await cancel({ token: await link() })).toMatchObject({ error: { reason: 'invalid' } })
    expect(user().status).toBe('banned')
  })
})
