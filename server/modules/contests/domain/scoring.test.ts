import { describe, expect, it } from 'vitest'
import { contestIpHash, evaluateEntrySignals, normalizeIpPrefix, rankContestEntries } from './scoring'

const now = new Date('2026-12-15T00:00:00Z')
const contestStartsAt = new Date('2026-12-01T00:00:00Z')

describe('contest scoring & anti-cheat domain', () => {
  it('T-64c truncates IPv6 to /64 prefix and derives per-contest HMAC', () => {
    expect(normalizeIpPrefix('2001:db8:85a3::8a2e:370:7334')).toBe('2001:0db8:85a3:0000')
    expect(normalizeIpPrefix('2001:db8:85a3:0:1::2')).toBe('2001:0db8:85a3:0000')
    expect(normalizeIpPrefix('192.0.2.10')).toBe('192.0.2.10')

    const h1 = contestIpHash('2001:db8:85a3::1', 'contest-1', 'secret')
    const h2 = contestIpHash('2001:db8:85a3::2', 'contest-1', 'secret')
    const hOtherContest = contestIpHash('2001:db8:85a3::1', 'contest-2', 'secret')
    expect(h1).toBe(h2)
    expect(h1).not.toBe(hOtherContest)
  })

  it('US-42.2 excludes likes from < 7d or suspended accounts; US-43.1 alerts only >= 10 counted likes', () => {
    const oldValid = new Date('2026-10-01T00:00:00Z')
    const newValid = new Date('2026-12-05T00:00:00Z') // > contestStartsAt AND <= now - 7d
    const tooNew = new Date('2026-12-10T00:00:00Z') // < 7d

    // 9 valid + 2 invalid => score 9, no alert even if all 9 share IP
    const underTen = [
      ...Array.from({ length: 9 }, () => ({ likerCreatedAt: oldValid, likerStatus: 'active', ipHash: 'ip-1' })),
      { likerCreatedAt: tooNew, likerStatus: 'active', ipHash: 'ip-1' },
      { likerCreatedAt: oldValid, likerStatus: 'suspended', ipHash: 'ip-1' },
    ]
    expect(evaluateEntrySignals({ contestStartsAt, now, signals: underTen })).toEqual({ score: 9, cheatAlert: false })

    // 10 valid with 4 (> 30%) created after contest start => alert
    const newAccountSpike = [
      ...Array.from({ length: 6 }, (_, i) => ({ likerCreatedAt: oldValid, likerStatus: 'active', ipHash: `ip-${i}` })),
      ...Array.from({ length: 4 }, (_, i) => ({
        likerCreatedAt: newValid,
        likerStatus: 'active',
        ipHash: `ip-n-${i}`,
      })),
    ]
    expect(evaluateEntrySignals({ contestStartsAt, now, signals: newAccountSpike })).toEqual({
      score: 10,
      cheatAlert: true,
    })

    // 10 valid with 3 (> 20%) from same IP => alert
    const sameIpSpike = [
      ...Array.from({ length: 3 }, () => ({ likerCreatedAt: oldValid, likerStatus: 'active', ipHash: 'ip-same' })),
      ...Array.from({ length: 7 }, (_, i) => ({ likerCreatedAt: oldValid, likerStatus: 'active', ipHash: `ip-${i}` })),
    ]
    expect(evaluateEntrySignals({ contestStartsAt, now, signals: sameIpSpike })).toEqual({
      score: 10,
      cheatAlert: true,
    })
  })

  it('US-42.3 breaks ties by earliest submission', () => {
    const ranked = rankContestEntries([
      { id: 'b', score: 10, submittedAt: new Date('2026-12-02T00:00:00Z') },
      { id: 'a', score: 10, submittedAt: new Date('2026-12-01T00:00:00Z') },
      { id: 'c', score: 15, submittedAt: new Date('2026-12-03T00:00:00Z') },
    ])
    expect(ranked.map((r) => [r.id, r.rank])).toEqual([
      ['c', 1],
      ['a', 2],
      ['b', 3],
    ])
  })
})
