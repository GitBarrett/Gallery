import { describe, expect, it } from 'vitest'
import { anActor } from '../../../../tests/builders/actor'
import { basePng } from '../../../../tests/builders/images'
import { inMemoryBugReportRepository } from '../../../../tests/fakes/in-memory-bug-report-repository'
import { inMemoryObjectStorage } from '../../../../tests/fakes/in-memory-object-storage'
import { inMemoryRateLimiter } from '../../../../tests/fakes/in-memory-rate-limiter'
import { inMemoryUnitOfWork } from '../../../../tests/fakes/in-memory-unit-of-work'
import { BUG_REPORT_MAX_SCREENSHOT_BYTES } from '../../../../shared/domain/feedback'
import { submitBugReport, type SubmitBugReportCommand } from './submit-bug-report'

function mutableClock(iso: string) {
  let current = new Date(iso)
  return {
    now: () => current,
    set: (nextIso: string) => {
      current = new Date(nextIso)
    },
  }
}

function setup(options: { humanPass?: boolean; uowThrows?: boolean } = {}) {
  const clock = mutableClock('2026-11-28T12:00:00Z')
  const { repo, reports, accountsCreated, admins } = inMemoryBugReportRepository()
  const { uow: baseUow, sent } = inMemoryUnitOfWork(repo)
  const uow = options.uowThrows
    ? {
        async run() {
          throw new Error('db failure')
        },
      }
    : baseUow
  const { storage, objects } = inMemoryObjectStorage()
  const limiter = inMemoryRateLimiter(clock)
  let seq = 0
  const ids = { next: () => `0193a000-0000-7000-8000-${String(++seq).padStart(12, '0')}` }
  const hmac = async (v: string) => `hmac:${v}`
  const human = async () => options.humanPass ?? true

  const submit = submitBugReport({ repo, uow, limiter, human, storage, hmac, ids, clock })
  return { submit, reports, accountsCreated, admins, sent, objects, clock }
}

const establishedActor = anActor()
const validBody = 'The upload button froze after selecting a PNG screenshot on Chrome.'

function makeCmd(more: Partial<SubmitBugReportCommand> = {}): SubmitBugReportCommand {
  return {
    actor: establishedActor,
    ip: '198.51.100.1',
    userAgent: 'Mozilla/5.0',
    category: 'upload_failed',
    body: validBody,
    pageUrl: 'https://legendaryshots.gg/upload#step1',
    turnstileToken: 'XXXX.DUMMY.TOKEN.XXXX',
    honeypot: '',
    elapsedMs: 5000,
    ...more,
  }
}

describe('submitBugReport', () => {
  it('US-60.1 stores a queued report, enqueues feedback outbox event, uploads screenshot, and returns BR- reference', async () => {
    const { submit, reports, accountsCreated, sent, objects } = setup()
    accountsCreated.set(establishedActor.id, new Date('2026-11-01T00:00:00Z'))
    const png = basePng()

    const result = await submit(
      makeCmd({
        screenshot: { bytes: png, declaredType: 'image/png' },
      }),
    )

    expect(result).toEqual({
      ok: true,
      value: { reference: 'BR-2611-0001', status: 'queued' },
    })
    expect(reports).toHaveLength(1)
    expect(reports[0]).toMatchObject({
      id: '0193a000-0000-7000-8000-000000000001',
      userId: establishedActor.id,
      ipHash: 'hmac:198.51.100.1',
      category: 'upload_failed',
      pageUrl: 'https://legendaryshots.gg/upload',
      screenshotKey: 'feedback/incoming/0193a000-0000-7000-8000-000000000001',
      status: 'queued',
    })
    expect(objects.has('feedback/incoming/0193a000-0000-7000-8000-000000000001')).toBe(true)
    expect(sent()).toEqual([{ topic: 'feedback', payload: { bugReportId: '0193a000-0000-7000-8000-000000000001' } }])
  })

  it('US-60.4 silently drops honeypot or < 3s submissions with neutral reference and no writes', async () => {
    const { submit, reports, sent, objects } = setup({ humanPass: false })

    const trap = await submit(makeCmd({ honeypot: 'http://spam.invalid', turnstileToken: '' }))
    const fast = await submit(makeCmd({ elapsedMs: 1500, turnstileToken: '' }))

    expect(trap.ok).toBe(true)
    expect(fast.ok).toBe(true)
    expect(reports).toHaveLength(0)
    expect(sent()).toHaveLength(0)
    expect(objects.size).toBe(0)
  })

  it('US-60.2 restricts visitors and unverified users to cant_sign_in and allows suspended verified members', async () => {
    const { submit, accountsCreated } = setup()
    accountsCreated.set(establishedActor.id, new Date('2026-11-01T00:00:00Z'))

    expect(await submit(makeCmd({ actor: null, category: 'upload_failed' }))).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'category_forbidden' },
    })
    expect(await submit(makeCmd({ actor: anActor({ emailVerified: false }), category: 'display' }))).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'category_forbidden' },
    })
    expect((await submit(makeCmd({ actor: null, category: 'cant_sign_in' }))).ok).toBe(true)
    expect((await submit(makeCmd({ actor: anActor({ status: 'suspended' }), category: 'other' }))).ok).toBe(true)
  })

  it('US-60.8 blocks accounts with 3 or more spam-marked bug reports', async () => {
    const { submit, reports, accountsCreated } = setup()
    accountsCreated.set(establishedActor.id, new Date('2026-11-01T00:00:00Z'))
    for (let i = 0; i < 3; i++) {
      reports.push({
        id: `spam-${i}`,
        userId: establishedActor.id,
        ipHash: 'h',
        category: 'other',
        body: validBody,
        pageUrl: null,
        userAgent: null,
        screenshotKey: null,
        fingerprint: `fp-${i}`,
        duplicateOf: null,
        status: 'spam',
        createdAt: new Date('2026-11-20T00:00:00Z'),
      })
    }

    expect(await submit(makeCmd())).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'bug_report_disabled' },
    })
  })

  it('US-60.3 enforces tiered rate limits for visitors (1/h, 3/d), young accounts (1/d), and established members (3/h, 10/d)', async () => {
    const { submit, accountsCreated, clock } = setup()
    // Visitor: 1/h, 3/d
    expect((await submit(makeCmd({ actor: null, category: 'cant_sign_in', ip: '203.0.113.10' }))).ok).toBe(true)
    const visitorBlocked = await submit(makeCmd({ actor: null, category: 'cant_sign_in', ip: '203.0.113.10' }))
    expect(visitorBlocked).toEqual({
      ok: false,
      error: { kind: 'rate_limited', retryAfterSeconds: expect.any(Number) },
    })

    // Young account (<24h): 1/day
    const young = anActor({ id: 'young-user' })
    accountsCreated.set(young.id, new Date('2026-11-28T10:00:00Z'))
    expect((await submit(makeCmd({ actor: young }))).ok).toBe(true)
    clock.set('2026-11-28T13:30:00Z')
    expect((await submit(makeCmd({ actor: young }))).ok).toBe(false)

    // Established member: 3/h
    const member = anActor({ id: 'old-user' })
    accountsCreated.set(member.id, new Date('2026-11-01T00:00:00Z'))
    for (let i = 0; i < 3; i++) {
      expect((await submit(makeCmd({ actor: member, body: `${validBody} #${i}` }))).ok).toBe(true)
    }
    expect(await submit(makeCmd({ actor: member }))).toEqual({
      ok: false,
      error: { kind: 'rate_limited', retryAfterSeconds: expect.any(Number) },
    })
  })

  it('validates Turnstile, body rules, and screenshot magic bytes / size limits, cleaning up R2 on UoW failure', async () => {
    const { submit: failHuman } = setup({ humanPass: false })
    expect(await failHuman(makeCmd())).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'turnstileToken', reason: 'failed' },
    })

    const { submit, accountsCreated } = setup()
    accountsCreated.set(establishedActor.id, new Date('2026-11-01T00:00:00Z'))
    expect(await submit(makeCmd({ body: 'too short' }))).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'body', reason: 'too_short' },
    })
    expect(await submit(makeCmd({ screenshot: { bytes: new Uint8Array(), declaredType: 'image/png' } }))).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'screenshot', reason: 'empty' },
    })
    expect(
      await submit(
        makeCmd({
          screenshot: { bytes: new Uint8Array(BUG_REPORT_MAX_SCREENSHOT_BYTES + 1), declaredType: 'image/png' },
        }),
      ),
    ).toEqual({ ok: false, error: { kind: 'too_large' } })
    expect(
      await submit(
        makeCmd({
          screenshot: { bytes: new TextEncoder().encode('<svg></svg>'), declaredType: 'image/png' },
        }),
      ),
    ).toEqual({ ok: false, error: { kind: 'invalid', field: 'screenshot', reason: 'unsupported_type' } })

    const failing = setup({ uowThrows: true })
    failing.accountsCreated.set(establishedActor.id, new Date('2026-11-01T00:00:00Z'))
    await expect(
      failing.submit(makeCmd({ screenshot: { bytes: basePng(), declaredType: 'image/png' } })),
    ).rejects.toThrow('db failure')
    expect(failing.objects.size).toBe(0)
  })

  it('US-60.5 marks normalized duplicates within 7 days and enqueues feedback; treats >7d as fresh', async () => {
    const { submit, reports, accountsCreated, clock } = setup()
    accountsCreated.set(establishedActor.id, new Date('2026-11-01T00:00:00Z'))

    const first = await submit(makeCmd({ body: 'Upload   button   FROZE on Chrome screenshot step!' }))
    expect(first).toEqual({ ok: true, value: { reference: 'BR-2611-0001', status: 'queued' } })

    clock.set('2026-12-01T12:00:00Z')
    const dup = await submit(makeCmd({ body: '  upload button froze on chrome screenshot step!  ' }))
    expect(dup).toEqual({ ok: true, value: { reference: 'BR-2612-0002', status: 'duplicate' } })
    expect(reports[1]!.duplicateOf).toBe(reports[0]!.id)

    clock.set('2026-12-10T12:00:00Z')
    const fresh = await submit(makeCmd({ body: 'upload button froze on chrome screenshot step!' }))
    expect(fresh).toEqual({ ok: true, value: { reference: 'BR-2612-0003', status: 'queued' } })
    expect(reports[2]!.duplicateOf).toBeNull()
  })

  it('US-60.6 trips the 30/h circuit breaker into held status and sends one hourly admin alert email', async () => {
    const { submit, reports, accountsCreated, admins, sent } = setup()
    accountsCreated.set(establishedActor.id, new Date('2026-11-01T00:00:00Z'))
    admins.add('admin-1')

    for (let i = 0; i < 30; i++) {
      reports.push({
        id: `seed-${i}`,
        userId: `u-${i}`,
        ipHash: 'h',
        category: 'other',
        body: `${validBody} ${i}`,
        pageUrl: null,
        userAgent: null,
        screenshotKey: null,
        fingerprint: `fp-${i}`,
        duplicateOf: null,
        status: 'sent',
        createdAt: new Date('2026-11-28T11:30:00Z'),
      })
    }

    const held1 = await submit(makeCmd({ body: `${validBody} new issue 31` }))
    const held2 = await submit(makeCmd({ body: `${validBody} new issue 32` }))

    expect(held1).toEqual({ ok: true, value: { reference: 'BR-2611-0001', status: 'held' } })
    expect(held2).toEqual({ ok: true, value: { reference: 'BR-2611-0002', status: 'held' } })
    expect(sent()).toEqual([{ topic: 'emails', payload: { template: 'feedback_breaker', userId: 'admin-1' } }])
  })
})
