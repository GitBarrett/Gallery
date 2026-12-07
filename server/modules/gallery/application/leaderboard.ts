import type { LeaderboardEntry, LeaderboardPeriod, LeaderboardResponse } from '../../../../shared/contracts/leaderboard'
import { qualityFromLikes, type QualityThresholds } from '../../../../shared/domain/quality'
import type { Clock } from '../../../platform/clock'
import { LEADERBOARD_LIMIT, LEADERBOARD_MIN_WEEK, nextMilestoneGap } from '../domain/leaderboard'

export interface LeaderboardSnapshotRow {
  rank: number
  id: string
  title: string
  width: number
  height: number
  author: { username: string }
  zone: { slug: string; nameEn: string; nameFr: string } | null
  likes: number
  publishedAt: Date
}

export interface LeaderboardRepository {
  readSnapshot(
    period: LeaderboardPeriod,
    versionSlug: string,
    limit: number,
  ): Promise<{ totalInPeriod: number; items: LeaderboardSnapshotRow[] }>
  readUserBest(
    period: LeaderboardPeriod,
    versionSlug: string,
    userId: string,
  ): Promise<{ photoId: string; title: string; rank: number; likes: number } | null>
  recomputeSnapshots(now: Date): Promise<void>
}

/**
 * Serves precomputed leaderboard snapshots (US-22, US-70.3, T-63).
 * When no explicit period is requested and `week` has < 10 captures, falls back to `month` then `all` (US-70.3).
 */
export const getLeaderboard =
  (deps: { repo: LeaderboardRepository; thresholds: () => Promise<QualityThresholds> }) =>
  async (query: {
    period?: LeaderboardPeriod
    version?: string
    viewerId: string | null
  }): Promise<LeaderboardResponse> => {
    const requestedPeriod: LeaderboardPeriod = query.period ?? 'week'
    const version = query.version ?? 'all'
    let effectivePeriod: LeaderboardPeriod = requestedPeriod
    let snapshot = await deps.repo.readSnapshot(effectivePeriod, version, LEADERBOARD_LIMIT)

    if (!query.period && snapshot.totalInPeriod < LEADERBOARD_MIN_WEEK) {
      const month = await deps.repo.readSnapshot('month', version, LEADERBOARD_LIMIT)
      if (month.totalInPeriod >= LEADERBOARD_MIN_WEEK) {
        effectivePeriod = 'month'
        snapshot = month
      } else {
        const all = await deps.repo.readSnapshot('all', version, LEADERBOARD_LIMIT)
        if (all.totalInPeriod > snapshot.totalInPeriod) {
          effectivePeriod = 'all'
          snapshot = all
        }
      }
    }

    const [thresholds, best] = await Promise.all([
      deps.thresholds(),
      query.viewerId ? deps.repo.readUserBest(effectivePeriod, version, query.viewerId) : Promise.resolve(null),
    ])

    const items: LeaderboardEntry[] = snapshot.items.map((row) => ({
      rank: row.rank,
      id: row.id,
      title: row.title,
      width: row.width,
      height: row.height,
      author: row.author,
      zone: row.zone,
      likes: row.likes,
      quality: qualityFromLikes(row.likes, thresholds),
      publishedAt: row.publishedAt.toISOString(),
    }))

    return {
      requestedPeriod,
      effectivePeriod,
      version,
      totalInPeriod: snapshot.totalInPeriod,
      items,
      yourBest: best
        ? {
            ...best,
            nextMilestone: nextMilestoneGap(best.rank),
          }
        : null,
    }
  }

/** Cron (every 5 min): recomputes `leaderboard_snapshots` when `features.leaderboard` is enabled (US-22.4). */
export const recomputeLeaderboard =
  (deps: { repo: LeaderboardRepository; clock: Clock; enabled: () => Promise<boolean> }) => async () => {
    if (!(await deps.enabled())) return { recomputed: false }
    await deps.repo.recomputeSnapshots(deps.clock.now())
    return { recomputed: true }
  }
