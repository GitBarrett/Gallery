import { describe, expect, it } from 'vitest'
import { fixedClock } from '../../../../tests/fakes/fixed-clock'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import { acceptCurrentTerms, getLegalStatus, publishLegalVersion, type LegalVersionsRepository } from './legal-versions'
import type { Actor } from './ports'

const admin: Actor = {
  id: 'admin-1',
  username: 'Thrall',
  role: 'admin',
  status: 'active',
  emailVerified: true,
  mfaVerified: true,
  avatar: null,
  reauthAt: new Date('2026-12-01T00:00:00Z'),
}

function makeRepo(): LegalVersionsRepository {
  const rows: Array<{ version: string; summaryEn: string; summaryFr: string; effectiveAt: Date }> = []
  return {
    listAll: async () => rows,
    findByVersion: async (v) => rows.find((r) => r.version === v) ?? null,
    create: async (input) => {
      rows.push(input)
      return input
    },
    activeMemberIds: async () => ['u-1', 'u-2'],
    acceptTerms: async () => {},
  }
}

describe('legal versions (T-70, US-74.2-3)', () => {
  it('US-74.2 enforces >= 15 days notice and notifies active members on publish', async () => {
    const repo = makeRepo()
    const events: unknown[] = []
    const uow: UnitOfWork<LegalVersionsRepository> = { run: (fn) => fn(repo, (e) => events.push(e)) }
    const clock = fixedClock('2026-12-01T00:00:00Z')

    const tooSoon = await publishLegalVersion({ uow, clock })({
      actor: admin,
      version: '2026-12',
      summaryEn: 'Updated rules.',
      summaryFr: 'Règles mises à jour.',
      effectiveAt: '2026-12-10T00:00:00Z',
    })
    expect(tooSoon).toEqual({
      ok: false,
      error: { kind: 'invalid', field: 'effectiveAt', reason: 'min_15_days_notice' },
    })

    const okRes = await publishLegalVersion({ uow, clock })({
      actor: admin,
      version: '2026-12',
      summaryEn: 'Updated rules.',
      summaryFr: 'Règles mises à jour.',
      effectiveAt: '2026-12-20T00:00:00Z',
    })
    expect(okRes.ok).toBe(true)
    expect(events).toHaveLength(2)

    const beforeEffective = await getLegalStatus({ repo, clock })()
    expect(beforeEffective.upcoming?.version).toBe('2026-12')

    const afterEffective = await getLegalStatus({ repo, clock: fixedClock('2026-12-21T00:00:00Z') })()
    expect(afterEffective.currentVersion).toBe('2026-12')
    expect(afterEffective.upcoming).toBeNull()

    expect(await acceptCurrentTerms({ repo, clock: fixedClock('2026-12-21T00:00:00Z') })({ actor: admin })).toEqual({
      version: '2026-12',
    })
  })
})
