import { z } from './zod'

export const AchievementCategory = z.enum(['exploration', 'social', 'rarity', 'contests', 'feats'])
export type AchievementCategory = z.infer<typeof AchievementCategory>

export const AchievementItem = z.strictObject({
  key: z.string(),
  category: AchievementCategory,
  points: z.int().min(0),
  unlocked: z.boolean(),
  progress: z.int().min(0),
  target: z.int().min(1),
  awardedAt: z.iso.datetime().nullable(),
})
export type AchievementItem = z.infer<typeof AchievementItem>

export const AchievementsResponse = z.strictObject({
  totalPoints: z.int().min(0),
  unlockedCount: z.int().min(0),
  totalCount: z.int().min(0),
  items: z.array(AchievementItem),
})
export type AchievementsResponse = z.infer<typeof AchievementsResponse>
