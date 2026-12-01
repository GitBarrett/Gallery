import { describe, expect, it } from 'vitest'
import { fixedClock } from '../../../../tests/fakes/fixed-clock'
import { inMemoryModerationQueue } from '../../../../tests/fakes/in-memory-moderation-queue'
import { inMemoryUnitOfWork } from '../../../../tests/fakes/in-memory-unit-of-work'
import { banAccount, liftBan, liftSuspension, sanctionAccount } from './sanctions'

const clock = fixedClock('2026-12-01T12:00:00Z')
const moderator = { id: 'mod', role: 'moderator' as const, mfaVerified: true }
const why = { reason: 'Insults in every comment.', rule: 'hate' as const }

function setup(status = 'active') {
  const fake = inMemoryModerationQueue()
  fake.targets.push({ targetType: 'profile', targetId: 'thrall', authorId: 'thrall', status, photoId: null })
  fake.reports.push({ targetType: 'profile', targetId: 'thrall', resolvedAt: null })
  const { uow, sent } = inMemoryUnitOfWork(fake.repo)
  return {
    fake,
    sent,
    sanction: sanctionAccount({ uow, clock }),
    lift: liftSuspension({ uow, clock }),
    ban: banAccount({ uow, clock, fingerprint: async (value) => `fp:${value}` }),
    liftBan: liftBan({ uow, clock }),
  }
}

describe('sanctions', () => {
  it('US-53.1 suspends for 7 days: history, account suspended until then, reports closed, journaled, told', async () => {
    const { fake, sent, sanction } = setup()
    const until = new Date('2026-12-08T12:00:00Z')
    expect(await sanction({ actor: moderator, userId: 'thrall', type: 'suspension', days: 7, ...why })).toEqual({
      ok: true,
      value: undefined,
    })
    expect(fake.sanctions).toEqual([
      { userId: 'thrall', type: 'suspension', endsAt: until, ...why, moderatorId: 'mod' },
    ])
    expect(fake.targets[0]!.status).toBe('suspended')
    expect(fake.suspended.get('thrall')).toEqual(until)
    expect(fake.reports[0]!.resolvedAt).toEqual(clock.now())
    expect(fake.audit).toMatchObject([{ action: 'sanction.suspension', before: { status: 'active' } }])
    expect(sent()).toEqual([
      {
        topic: 'notifications',
        payload: {
          type: 'moderation',
          userId: 'thrall',
          outcome: 'suspended',
          until: until.toISOString(),
          ...why,
          automated: false,
        },
      },
    ])
  })

  it('US-53.1 warns without touching the account', async () => {
    const { fake, sent, sanction } = setup()
    await sanction({ actor: moderator, userId: 'thrall', type: 'warning', ...why })
    expect(fake.targets[0]!.status).toBe('active')
    expect(fake.sanctions).toMatchObject([{ type: 'warning', endsAt: null }])
    expect(sent()).toMatchObject([{ payload: { outcome: 'warned', ...why } }])
  })

  it('US-53.1 refuses 0 or 91 days, a banned account, an unknown one and a member', async () => {
    const { sanction } = setup()
    for (const days of [0, 91, 1.5])
      expect(await sanction({ actor: moderator, userId: 'thrall', type: 'suspension', days, ...why })).toEqual({
        ok: false,
        error: { kind: 'invalid', field: 'days', reason: 'range' },
      })
    expect(await setup('banned').sanction({ actor: moderator, userId: 'thrall', type: 'warning', ...why })).toEqual({
      ok: false,
      error: { kind: 'conflict', reason: 'account_ended' },
    })
    expect(await sanction({ actor: moderator, userId: 'nobody', type: 'warning', ...why })).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
    expect(
      await sanction({ actor: { ...moderator, role: 'user' }, userId: 'thrall', type: 'warning', ...why }),
    ).toMatchObject({ error: { reason: 'role' } })
  })

  it('US-53.1 lifts a suspension before its end: account active, sanction marked lifted, told', async () => {
    const { fake, sent, sanction, lift } = setup()
    await sanction({ actor: moderator, userId: 'thrall', type: 'suspension', days: 30, ...why })
    expect(await lift({ actor: moderator, userId: 'thrall', reason: 'Apologised in the forum.' })).toEqual({
      ok: true,
      value: undefined,
    })
    expect(fake.targets[0]!.status).toBe('active')
    expect(fake.sanctions[0]!.liftedBy).toBe('mod')
    expect(sent().at(-1)).toMatchObject({
      payload: { outcome: 'suspension_lifted', reason: 'Apologised in the forum.' },
    })
    expect(await lift({ actor: moderator, userId: 'thrall', reason: 'Apologised in the forum.' })).toEqual({
      ok: false,
      error: { kind: 'conflict', reason: 'not_suspended' },
    })
  })

  const admin = { id: 'jaina', role: 'admin' as const, mfaVerified: true, reauthAt: new Date('2026-12-01T11:58:00Z') }

  it('US-53.3 US-53.5 an admin bans: account ended, its identities fingerprinted a year, journaled, told by email', async () => {
    const { fake, sent, ban } = setup()
    fake.identities.set('thrall', { email: 'Thrall@Example.com', oauth: [{ provider: 'google', subject: 'g-7' }] })
    expect(await ban({ actor: admin, userId: 'thrall', ...why })).toEqual({ ok: true, value: undefined })
    expect(fake.targets[0]!.status).toBe('banned')
    expect(fake.sanctions).toMatchObject([{ type: 'ban', endsAt: null, moderatorId: 'jaina' }])
    expect(fake.bannedRows).toEqual([
      {
        emailHmac: 'fp:email:thrall@example.com',
        oauthSubjectHmacs: ['fp:oauth:google:g-7'],
        reasonRef: 'sanction-1',
        expiresAt: new Date('2027-12-01T12:00:00Z'),
      },
    ])
    expect(fake.reports[0]!.resolvedAt).toEqual(clock.now())
    expect(fake.audit).toMatchObject([{ action: 'sanction.ban', after: { status: 'banned' } }])
    expect(sent()).toEqual([
      { topic: 'emails', payload: { template: 'account_banned', userId: 'thrall', reason: why.reason } },
    ])
  })

  it('US-53.4 only an admin reauthenticated within 5 min bans; not oneself, not twice', async () => {
    const { ban } = setup()
    expect(await ban({ actor: { ...moderator, reauthAt: admin.reauthAt }, userId: 'thrall', ...why })).toMatchObject({
      error: { reason: 'role' },
    })
    expect(await ban({ actor: { ...admin, reauthAt: null }, userId: 'thrall', ...why })).toMatchObject({
      error: { reason: 'reauth_required' },
    })
    expect(await ban({ actor: { ...admin, id: 'thrall' }, userId: 'thrall', ...why })).toEqual({
      ok: false,
      error: { kind: 'conflict', reason: 'self' },
    })
    expect(await setup('banned').ban({ actor: admin, userId: 'thrall', ...why })).toEqual({
      ok: false,
      error: { kind: 'conflict', reason: 'account_ended' },
    })
  })

  it('US-53.4 an admin lifts the ban: account active, fingerprints removed, journaled, told', async () => {
    const { fake, sent, ban, liftBan } = setup()
    await ban({ actor: admin, userId: 'thrall', ...why })
    expect(await liftBan({ actor: admin, userId: 'thrall', reason: 'Appeal accepted by email.' })).toEqual({
      ok: true,
      value: undefined,
    })
    expect(fake.targets[0]!.status).toBe('active')
    expect(fake.bannedRows).toEqual([])
    expect(fake.sanctions[0]!.liftedBy).toBe('jaina')
    expect(sent().at(-1)).toMatchObject({ payload: { outcome: 'ban_lifted' } })
    expect(await liftBan({ actor: admin, userId: 'thrall', reason: 'Appeal accepted by email.' })).toMatchObject({
      error: { reason: 'not_banned' },
    })
    expect(await liftBan({ actor: moderator, userId: 'thrall', reason: 'Appeal accepted by email.' })).toMatchObject({
      error: { reason: 'role' },
    })
  })
})
