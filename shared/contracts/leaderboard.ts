import { QUALITIES } from '../domain/quality'
import { z } from './zod'

export const LEADERBOARD_PERIODS = ['week', 'month', 'all'] as const
export type LeaderboardPeriod = (typeof LEADERBOARD_PERIODS)[number]

/** GET /api/leaderboard (US-22, US-70.3, v1.x, T-63). */
export const LeaderboardQuery = z.strictObject({
  period: z.enum(LEADERBOARD_PERIODS).optional(),
  version: z.string().trim().min(1).max(64).optional(),
})
export type LeaderboardQuery = z.infer<typeof LeaderboardQuery>

export const LeaderboardEntry = z.strictObject({
  rank: z.int().min(1).max(50),
  id: z.uuid(),
  title: z.string(),
  width: z.int(),
  height: z.int(),
  author: z.strictObject({ username: z.string() }),
  zone: z.strictObject({ slug: z.string(), nameEn: z.string(), nameFr: z.string() }).nullable(),
  likes: z.int().min(0),
  quality: z.enum(QUALITIES),
  publishedAt: z.iso.datetime(),
})
export type LeaderboardEntry = z.infer<typeof LeaderboardEntry>

export const LeaderboardResponse = z.strictObject({
  requestedPeriod: z.enum(LEADERBOARD_PERIODS),
  effectivePeriod: z.enum(LEADERBOARD_PERIODS),
  version: z.string(),
  totalInPeriod: z.int().min(0),
  items: z.array(LeaderboardEntry),
  yourBest: z
    .strictObject({
      photoId: z.uuid(),
      title: z.string(),
      rank: z.int().min(1),
      likes: z.int().min(0),
      nextMilestone: z
        .strictObject({
          targetRank: z.int().min(1),
          positionsAway: z.int().min(1),
        })
        .nullable(),
    })
    .nullable(),
})
export type LeaderboardResponse = z.infer<typeof LeaderboardResponse>
