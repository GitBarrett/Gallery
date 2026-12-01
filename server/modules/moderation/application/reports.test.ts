import { describe, expect, it } from 'vitest'
import { fixedClock } from '../../../../tests/fakes/fixed-clock'
import { inMemoryRateLimiter } from '../../../../tests/fakes/in-memory-rate-limiter'
import { inMemoryReportsRepository } from '../../../../tests/fakes/in-memory-reports-repository'
import { inMemoryUnitOfWork } from '../../../../tests/fakes/in-memory-unit-of-work'
import { reportContent } from './reports'

const clock = fixedClock('2026-11-24T12:00:00Z')
const oldVerified = new Date('2026-11-01T12:00:00Z')
const newVerified = new Date('2026-11-22T12:00:00Z')

function setup() {
  const fake = inMemoryReportsRepository()
  const { uow } = inMemoryUnitOfWork(fake.repo)
  const hidden: string[] = []
  const run = reportContent({
    uow,
    limiter: inMemoryRateLimiter(clock),
    clock,
    reportsToHide: async () => 3,
    images: { hide: async (photoId) => void hidden.push(photoId) },
  })
  fake.targets.push({ targetType: 'photo', targetId: 'p1', ownerId: 'author', status: 'published' })
  fake.targets.push({ targetType: 'profile', targetId: 'author', ownerId: 'author', status: 'active' })
  for (const id of ['r1', 'r2', 'r3']) fake.reporters.set(id, { emailVerifiedAt: oldVerified, status: 'active' })
  fake.reporters.set('young', { emailVerifiedAt: newVerified, status: 'active' })
  const actor = (id: string) => ({
    id,
    username: id,
    role: 'user' as const,
    status: 'active',
    emailVerified: true,
    mfaVerified: false,
  })
  return { fake, run, actor, hidden }
}

describe('reportContent (T-50)', () => {
  it('US-51.1 US-51.3 records a report once and ignores duplicates from the same member', async () => {
    const { fake, run, actor } = setup()
    expect(await run({ actor: actor('r1'), targetType: 'photo', targetId: 'p1', reason: 'spam' })).toEqual({
      ok: true,
      value: { recorded: true, hidden: false },
    })
    expect(await run({ actor: actor('r1'), targetType: 'photo', targetId: 'p1', reason: 'spam' })).toEqual({
      ok: true,
      value: { recorded: false, hidden: false },
    })
    expect(fake.reports).toHaveLength(1)
  })

  it('US-51.2 auto-hides after 3 eligible reports, while ineligible (<7 days) reports do not trigger hiding', async () => {
    const { fake, run, actor, hidden } = setup()
    await run({ actor: actor('young'), targetType: 'photo', targetId: 'p1', reason: 'nudity' })
    await run({ actor: actor('r1'), targetType: 'photo', targetId: 'p1', reason: 'nudity' })
    await run({ actor: actor('r2'), targetType: 'photo', targetId: 'p1', reason: 'nudity' })
    expect(fake.targets[0]!.status).toBe('published') // only 2 eligible so far
    expect(hidden).toEqual([])

    const third = await run({ actor: actor('r3'), targetType: 'photo', targetId: 'p1', reason: 'nudity' })
    expect(third).toEqual({ ok: true, value: { recorded: true, hidden: true } })
    expect(fake.targets[0]!.status).toBe('hidden')
    expect(hidden).toEqual(['p1']) // its images leave the edge cache
  })

  it('US-51.1 supports reporting a profile and refuses reporting own content', async () => {
    const { run, actor } = setup()
    expect(await run({ actor: actor('author'), targetType: 'profile', targetId: 'author', reason: 'spam' })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'owner' },
    })
    expect(await run({ actor: actor('r1'), targetType: 'profile', targetId: 'author', reason: 'hate' })).toEqual({
      ok: true,
      value: { recorded: true, hidden: false },
    })
  })

  it('US-51.4 rate-limits after 20 reports in 24 hours', async () => {
    const { fake, run, actor } = setup()
    for (let i = 0; i < 20; i++) {
      const targetId = `p-${i}`
      fake.targets.push({ targetType: 'photo', targetId, ownerId: 'author', status: 'published' })
      expect((await run({ actor: actor('r1'), targetType: 'photo', targetId, reason: 'spam' })).ok).toBe(true)
    }
    const over = await run({ actor: actor('r1'), targetType: 'photo', targetId: 'p1', reason: 'spam' })
    expect(over).toMatchObject({ ok: false, error: { kind: 'rate_limited' } })
  })
})
