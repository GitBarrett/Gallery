export const LEADERBOARD_LIMIT = 50
export const LEADERBOARD_MIN_WEEK = 10
export const LEADERBOARD_MILESTONES = [200, 100, 50, 10] as const

/** Next milestone rank (#200, #100, #50, #10) above `rank` (US-22.3), or null when already in top 10. */
export function nextMilestoneGap(rank: number): { targetRank: number; positionsAway: number } | null {
  for (const targetRank of LEADERBOARD_MILESTONES) {
    if (rank > targetRank) {
      return { targetRank, positionsAway: rank - targetRank }
    }
  }
  return null
}
