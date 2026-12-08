import { describe, expect, it, vi } from 'vitest'
import { fixedClock } from '../../../../tests/fakes/fixed-clock'
import { downloadDataExport, requestDataExport, type DataExportRepository } from './data-export'
import type { Actor } from './ports'

const actor: Actor = {
  id: 'u-1',
  username: 'Kaelys',
  role: 'user',
  status: 'active',
  emailVerified: true,
  mfaVerified: false,
  avatar: null,
  reauthAt: null,
}

const bundle = {
  exportedAt: '2026-12-07T00:00:00.000Z',
  account: {
    id: 'u-1',
    username: 'Kaelys',
    email: 'k@example.com',
    bio: null,
    locale: 'en',
    faction: null,
    createdAt: '2026-11-01T00:00:00.000Z',
  },
  captures: [],
  comments: [],
  likes: [],
}

describe('data export (US-06)', () => {
  it('US-06.1 creates export, emails a 7-day signed link, and downloads bundle via token', async () => {
    const sent: Array<{ to: string; subject: string; text: string }> = []
    const clock = fixedClock('2026-12-07T10:00:00Z')
    const repo: DataExportRepository = {
      latestForUser: async () => null,
      create: async () => ({ id: 'exp-1' }),
      findById: async () => ({ id: 'exp-1', userId: 'u-1', expiresAt: new Date('2026-12-14T10:00:00Z') }),
      collectBundle: async () => bundle,
    }

    const res = await requestDataExport({
      repo,
      mailer: { send: async (m) => void sent.push(m) },
      clock,
      secret: 'export-secret',
      siteUrl: 'https://legendaryshots.cc',
    })({ actor })

    expect(res.ok).toBe(true)
    expect(sent).toHaveLength(1)
    const token = decodeURIComponent(sent[0]!.text.match(/token=([^\s]+)/)![1]!)
    const downloaded = await downloadDataExport({ repo, clock, secret: 'export-secret' })({ token })
    expect(downloaded).toEqual({ ok: true, value: bundle })
  })

  it('US-06.2 enforces 1 export per 7 days', async () => {
    const clock = fixedClock('2026-12-07T10:00:00Z')
    const send = vi.fn(async () => {})
    const repo: DataExportRepository = {
      latestForUser: async () => ({
        id: 'exp-prev',
        requestedAt: new Date('2026-12-05T10:00:00Z'),
        expiresAt: new Date('2026-12-12T10:00:00Z'),
      }),
      create: async () => ({ id: 'exp-2' }),
      findById: async () => null,
      collectBundle: async () => bundle,
    }

    const res = await requestDataExport({
      repo,
      mailer: { send },
      clock,
      secret: 'export-secret',
      siteUrl: 'https://legendaryshots.cc',
    })({ actor })

    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.error.kind).toBe('rate_limited')
    expect(send).not.toHaveBeenCalled()
  })
})
