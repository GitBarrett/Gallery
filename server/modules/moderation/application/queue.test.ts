import { describe, expect, it } from 'vitest'
import { fixedClock } from '../../../../tests/fakes/fixed-clock'
import { inMemoryModerationQueue } from '../../../../tests/fakes/in-memory-moderation-queue'
import { inMemoryUnitOfWork } from '../../../../tests/fakes/in-memory-unit-of-work'
import { decideModeration, inspectCapture, listModerationQueue, removeAbusiveLink, undoDecision } from './queue'

const clock = fixedClock('2026-12-01T12:00:00Z')
const moderator = { id: 'mod', role: 'moderator' as const, mfaVerified: true }
const why = { reason: 'Shows a private address.', rule: 'personal_info' as const }

function setup() {
  const fake = inMemoryModerationQueue()
  fake.targets.push(
    { targetType: 'photo', targetId: 'p1', authorId: 'ash', status: 'published', photoId: 'p1' },
    { targetType: 'photo', targetId: 'p2', authorId: 'ash', status: 'hidden', photoId: 'p2' },
    { targetType: 'photo', targetId: 'p3', authorId: 'jaina', status: 'rejected', photoId: 'p3' },
    { targetType: 'comment', targetId: 'c1', authorId: 'jaina', status: 'visible', photoId: 'p1' },
    { targetType: 'profile', targetId: 'thrall', authorId: 'thrall', status: 'active', photoId: null },
  )
  for (const [targetType, targetId] of [
    ['photo', 'p1'],
    ['photo', 'p2'], // hidden by its reports, waiting for a moderator
    ['comment', 'c1'],
    ['profile', 'thrall'],
  ] as const)
    fake.reports.push({ targetType, targetId, resolvedAt: null })
  const { uow, sent } = inMemoryUnitOfWork(fake.repo)
  const moves: string[] = []
  const images = {
    hide: async (id: string) => void moves.push(`hide ${id}`),
    restore: async (id: string) => void moves.push(`restore ${id}`),
    remove: async (id: string) => void moves.push(`remove ${id}`),
    restorable: async () => inTrash.value,
  }
  const inTrash = { value: true }
  return {
    fake,
    sent,
    moves,
    inTrash,
    decide: decideModeration({ uow, images, clock }),
    undo: undoDecision({ uow, images, clock }),
    removeLink: removeAbusiveLink({ uow }),
    inspect: inspectCapture(fake),
    list: listModerationQueue(fake),
  }
}

describe('moderation queue', () => {
  it('US-52.1 lists the captures under review and every target with an open report; a member or a moderator before the TOTP: 403', async () => {
    const { list } = setup()
    const listed = await list({ actor: moderator })
    expect(listed.ok && listed.value.map((i) => i.targetId)).toEqual(['p1', 'p2', 'c1', 'thrall'])
    expect(await list({ actor: { ...moderator, role: 'user' } })).toMatchObject({ error: { reason: 'role' } })
    expect(await list({ actor: { ...moderator, mfaVerified: false } })).toMatchObject({
      error: { reason: 'mfa_required' },
    })
  })

  it('US-52.2 US-58.1 hides a reported capture: images to trash, reports closed, journaled, author told why', async () => {
    const { fake, sent, moves, decide } = setup()
    expect(await decide({ actor: moderator, targetType: 'photo', targetId: 'p1', decision: 'hidden', ...why })).toEqual(
      { ok: true, value: undefined },
    )
    expect(fake.targets[0]!.status).toBe('hidden')
    expect(moves).toEqual(['hide p1'])
    expect(fake.reports[0]!.resolvedAt).toEqual(clock.now())
    expect(fake.audit).toEqual([
      {
        actorId: 'mod',
        action: 'moderation.decision',
        targetType: 'photo',
        targetId: 'p1',
        before: { status: 'published' },
        after: { status: 'hidden', decision: 'hidden', ...why },
      },
    ])
    expect(sent()).toEqual([
      {
        topic: 'notifications',
        payload: { type: 'moderation', userId: 'ash', photoId: 'p1', outcome: 'hidden', ...why, automated: false },
      },
    ])
  })

  it('US-52.2 publishes a hidden capture again: images back; a capture kept online only closes its reports', async () => {
    const { fake, sent, moves, decide } = setup()
    await decide({ actor: moderator, targetType: 'photo', targetId: 'p2', decision: 'published', ...why })
    expect(fake.targets[1]!.status).toBe('published')
    expect(moves).toEqual(['restore p2'])
    expect(sent()).toMatchObject([{ payload: { photoId: 'p2', outcome: 'published' } }])

    await decide({ actor: moderator, targetType: 'photo', targetId: 'p1', decision: 'published', ...why })
    expect(sent()).toHaveLength(1) // nothing changed for the author
    expect(fake.reports[0]!.resolvedAt).toEqual(clock.now())
  })

  it('US-71.3 explains the quality of a first capture that a moderator publishes', async () => {
    const { fake, sent, decide } = setup()
    fake.targets.push({
      targetType: 'photo',
      targetId: 'p4',
      authorId: 'valeera',
      status: 'pending_review',
      photoId: 'p4',
    })
    await decide({ actor: moderator, targetType: 'photo', targetId: 'p4', decision: 'published', ...why })
    expect(sent()).toMatchObject([
      { payload: { type: 'moderation', outcome: 'published' } },
      { payload: { type: 'quality', userId: 'valeera', photoId: 'p4', quality: 'poor' } },
    ])
  })

  it('US-52.2 removes a capture with its original; a removed capture comes back through the undo only', async () => {
    const { fake, moves, decide } = setup()
    await decide({ actor: moderator, targetType: 'photo', targetId: 'p1', decision: 'rejected', ...why })
    expect(fake.targets[0]!.status).toBe('rejected')
    expect(moves).toEqual(['remove p1'])
    expect(
      await decide({ actor: moderator, targetType: 'photo', targetId: 'p3', decision: 'published', ...why }),
    ).toEqual({ ok: false, error: { kind: 'conflict', reason: 'undo_required' } })
  })

  it('US-52.2 hides a comment, the author told on the capture; dismisses a profile without telling anyone', async () => {
    const { fake, sent, moves, decide } = setup()
    await decide({ actor: moderator, targetType: 'comment', targetId: 'c1', decision: 'hidden', ...why })
    expect(fake.targets[3]!.status).toBe('hidden')
    await decide({ actor: moderator, targetType: 'profile', targetId: 'thrall', decision: 'dismissed', ...why })
    const closed = (id: string) => fake.reports.find((r) => r.targetId === id)!.resolvedAt !== null
    expect(['p1', 'c1', 'thrall'].map(closed)).toEqual([false, true, true])
    expect(sent()).toEqual([
      {
        topic: 'notifications',
        payload: {
          type: 'moderation',
          userId: 'jaina',
          photoId: 'p1',
          commentId: 'c1',
          outcome: 'hidden',
          ...why,
          automated: false,
        },
      },
    ])
    expect(moves).toEqual([])
    expect(fake.audit.map((a) => a.targetType)).toEqual(['comment', 'profile'])
  })

  it('US-52.3 refuses a member, an unknown target and a decision that does not fit the target', async () => {
    const { decide } = setup()
    expect(
      await decide({
        actor: { ...moderator, role: 'user' },
        targetType: 'photo',
        targetId: 'p1',
        decision: 'hidden',
        ...why,
      }),
    ).toMatchObject({ error: { reason: 'role' } })
    expect(
      await decide({ actor: moderator, targetType: 'photo', targetId: 'nope', decision: 'hidden', ...why }),
    ).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
    expect(
      await decide({ actor: moderator, targetType: 'comment', targetId: 'c1', decision: 'rejected', ...why }),
    ).toEqual({ ok: false, error: { kind: 'invalid', field: 'decision', reason: 'target' } })
  })

  it('US-52.6 undoes the removal of a capture: published, journaled, author told why, files back through the queue', async () => {
    const { fake, sent, undo, inspect } = setup()
    expect(await inspect({ actor: moderator, photoId: 'p3' })).toMatchObject({
      ok: true,
      value: { status: 'rejected', scores: { nudity: 0.95 } },
    })
    expect(await undo({ actor: moderator, photoId: 'p3', ...why })).toEqual({ ok: true, value: undefined })
    expect(fake.targets[2]!.status).toBe('published')
    expect(fake.audit).toMatchObject([{ action: 'moderation.undo', targetId: 'p3', before: { status: 'rejected' } }])
    expect(sent()).toEqual([
      {
        topic: 'notifications',
        payload: { type: 'moderation', userId: 'jaina', photoId: 'p3', outcome: 'published', ...why, automated: false },
      },
      { topic: 'notifications', payload: { type: 'quality', userId: 'jaina', photoId: 'p3', quality: 'poor' } },
      { topic: 'photo-process', payload: { kind: 'restore', photoId: 'p3' } },
    ])
  })

  it('US-52.6 refuses to undo a capture that was not removed, or whose files left trash/; a member is refused', async () => {
    const { undo, inTrash, inspect } = setup()
    expect(await undo({ actor: moderator, photoId: 'p1', ...why })).toEqual({
      ok: false,
      error: { kind: 'conflict', reason: 'not_removed' },
    })
    inTrash.value = false
    expect(await undo({ actor: moderator, photoId: 'p3', ...why })).toEqual({
      ok: false,
      error: { kind: 'conflict', reason: 'trash_purged' },
    })
    expect(await undo({ actor: { ...moderator, role: 'user' }, photoId: 'p3', ...why })).toMatchObject({
      error: { reason: 'role' },
    })
    expect(await inspect({ actor: moderator, photoId: 'gone' })).toEqual({ ok: false, error: { kind: 'not_found' } })
  })

  it('US-82.6 removes an abusive link of a profile: journaled with its handle, the member told why', async () => {
    const { fake, sent, removeLink, list } = setup()
    fake.links.push({ userId: 'thrall', platform: 'twitch', handle: 'Insults_tv' })
    const listed = await list({ actor: moderator })
    expect(listed.ok && listed.value.find((i) => i.targetId === 'thrall')?.links).toEqual([
      { platform: 'twitch', handle: 'Insults_tv' },
    ])
    expect(await removeLink({ actor: moderator, userId: 'thrall', platform: 'twitch', ...why })).toEqual({
      ok: true,
      value: undefined,
    })
    expect(fake.links).toEqual([])
    expect(fake.audit).toMatchObject([
      {
        action: 'moderation.social_link_removed',
        targetId: 'thrall',
        before: { platform: 'twitch', handle: 'Insults_tv' },
      },
    ])
    expect(sent()).toEqual([
      {
        topic: 'notifications',
        payload: {
          type: 'moderation',
          userId: 'thrall',
          outcome: 'link_removed',
          platform: 'twitch',
          ...why,
          automated: false,
        },
      },
    ])
    expect(await removeLink({ actor: moderator, userId: 'thrall', platform: 'twitch', ...why })).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
    expect(
      await removeLink({ actor: { ...moderator, mfaVerified: false }, userId: 'thrall', platform: 'x', ...why }),
    ).toMatchObject({ error: { reason: 'mfa_required' } })
  })
})
