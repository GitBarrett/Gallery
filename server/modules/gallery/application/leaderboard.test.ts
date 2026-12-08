import { describe, expect, it } from 'vitest'
import type { QualityThresholds } from '../../../../shared/domain/quality'
import { nextMilestoneGap } from '../domain/leaderboard'
import { getLeaderboard, type LeaderboardRepository, type LeaderboardSnapshotRow } from './leaderboard'

const thresholds: QualityThresholds = { uncommon: 10, rare: 25, epic: 60, legendary: 150 }

const row = (rank: number): LeaderboardSnapshotRow => ({
  rank,
  id: `0193a000-0000-7000-8000-0000000000${String(rank).padStart(2, '0')}`,
  title: `Capture #${rank}`,
  width: 1920,
  height: 1080,
  author: { username: 'Kaelys' },
  zone: null,
  likes: 200 - rank,
  publishedAt: new Date('2026-12-01T10:00:00.000Z'),
})

describe('leaderboard', () => {
  it('US-22.3 computes milestone gaps for #200, #100, #50, #10', () => {
    expect(nextMilestoneGap(250)).toEqual({ targetRank: 200, positionsAway: 50 })
    expect(nextMilestoneGap(120)).toEqual({ targetRank: 100, positionsAway: 20 })
    expect(nextMilestoneGap(60)).toEqual({ targetRank: 50, positionsAway: 10 })
    expect(nextMilestoneGap(15)).toEqual({ targetRank: 10, positionsAway: 5 })
    expect(nextMilestoneGap(10)).toBeNull()
    expect(nextMilestoneGap(1)).toBeNull()
  })

  it('US-70.3 falls back from week to month or all when week has fewer than 10 captures', async () => {
    const repo: LeaderboardRepository = {
      readSnapshot: async (period) => {
        if (period === 'week') return { totalInPeriod: 4, items: [row(1)] }
        if (period === 'month') return { totalInPeriod: 15, items: [row(1), row(2)] }
        return { totalInPeriod: 30, items: [row(1)] }
      },
      readUserBest: async () => ({ photoId: row(1).id, title: 'My Shot', rank: 65, likes: 12 }),
      recomputeSnapshots: async () => {},
    }

    const res = await getLeaderboard({ repo, thresholds: async () => thresholds })({ viewerId: 'u-1' })
    expect(res.effectivePeriod).toBe('month')
    expect(res.totalInPeriod).toBe(15)
    expect(res.yourBest).toEqual({
      photoId: row(1).id,
      title: 'My Shot',
      rank: 65,
      likes: 12,
      nextMilestone: { targetRank: 50, positionsAway: 15 },
    })
  })

  it('US-22.5 respects explicit period and version selection without fallback', async () => {
    const repo: LeaderboardRepository = {
      readSnapshot: async () => ({ totalInPeriod: 3, items: [row(1)] }),
      readUserBest: async () => null,
      recomputeSnapshots: async () => {},
    }

    const res = await getLeaderboard({ repo, thresholds: async () => thresholds })({
      period: 'week',
      version: 'retail',
      viewerId: null,
    })
    expect(res.effectivePeriod).toBe('week')
    expect(res.version).toBe('retail')
  })
})
