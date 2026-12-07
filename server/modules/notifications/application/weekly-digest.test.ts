import { describe, expect, it, vi } from 'vitest'
import { sendWeeklyDigests, unsubscribeWeeklyDigest } from './weekly-digest'
import type { DigestRepository } from './ports'

const secret = 'test-digest-secret'
const fixedClock = (date: Date) => ({ now: () => date })

describe('weekly-digest', () => {
  it('US-36.1 sends a summary email with a one-click unsubscribe link that works without sign-in', async () => {
    const sent: Array<{ to: string; subject: string; text: string; html?: string }> = []
    const disableWeeklyDigest = vi.fn(async () => {})
    const repo: DigestRepository = {
      digestCandidates: async () => [
        {
          userId: '0193a000-0000-7000-8000-0000000000a1',
          email: 'kaelys@example.com',
          username: 'Kaelys',
          locale: 'en',
          totalUnread: 4,
          byType: { like: 3, comment: 1 },
        },
      ],
      disableWeeklyDigest,
    }

    const result = await sendWeeklyDigests({
      repo,
      mailer: { send: async (m) => void sent.push(m) },
      clock: fixedClock(new Date('2026-12-07T08:00:00.000Z')),
      secret,
      siteUrl: 'https://legendaryshots.cc',
      enabled: async () => true,
    })()

    expect(result).toEqual({ sent: 1 })
    expect(sent).toHaveLength(1)
    expect(sent[0]!.to).toBe('kaelys@example.com')
    expect(sent[0]!.subject).toContain('4 unread')
    const match = sent[0]!.text.match(/token=([^\s]+)/)
    expect(match).toBeTruthy()
    const token = decodeURIComponent(match![1]!)

    const unsub = await unsubscribeWeeklyDigest({ repo, secret })({ token })
    expect(unsub).toEqual({ ok: true, value: undefined })
    expect(disableWeeklyDigest).toHaveBeenCalledWith('0193a000-0000-7000-8000-0000000000a1')
  })

  it('US-36.2 sends no email when there are no unread notifications or when the feature flag is off', async () => {
    const send = vi.fn(async () => {})
    const repo: DigestRepository = {
      digestCandidates: async () => [],
      disableWeeklyDigest: async () => {},
    }

    expect(
      await sendWeeklyDigests({
        repo,
        mailer: { send },
        clock: fixedClock(new Date('2026-12-07T08:00:00.000Z')),
        secret,
        siteUrl: 'https://legendaryshots.cc',
        enabled: async () => true,
      })(),
    ).toEqual({ sent: 0 })

    expect(
      await sendWeeklyDigests({
        repo: {
          digestCandidates: async () => [
            {
              userId: 'u1',
              email: 'a@b.c',
              username: 'A',
              locale: 'en',
              totalUnread: 2,
              byType: { like: 2 },
            },
          ],
          disableWeeklyDigest: async () => {},
        },
        mailer: { send },
        clock: fixedClock(new Date('2026-12-07T08:00:00.000Z')),
        secret,
        siteUrl: 'https://legendaryshots.cc',
        enabled: async () => false,
      })(),
    ).toEqual({ sent: 0 })

    expect(send).not.toHaveBeenCalled()
  })
})
