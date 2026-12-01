import { describe, expect, it } from 'vitest'
import { fixedClock } from '../../../../tests/fakes/fixed-clock'
import { inMemoryModerationQueue } from '../../../../tests/fakes/in-memory-moderation-queue'
import { inMemoryUnitOfWork } from '../../../../tests/fakes/in-memory-unit-of-work'
import { liftSuspension, sanctionAccount } from './sanctions'

const clock = fixedClock('2026-12-01T12:00:00Z')
const moderator = { id: 'mod', role: 'moderator' as const, mfaVerified: true }
const why = { reason: 'Insults in every comment.', rule: 'hate' as const }

function setup(status = 'active') {
  const fake = inMemoryModerationQueue()
  fake.targets.push({ targetType: 'profile', targetId: 'thrall', authorId: 'thrall', status, photoId: null })
  fake.reports.push({ targetType: 'profile', targetId: 'thrall', resolvedAt: null })
  const { uow, sent } = inMemoryUnitOfWork(fake.repo)
  return { fake, sent, sanction: sanctionAccount({ uow, clock }), lift: liftSuspension({ uow, clock }) }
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
})
