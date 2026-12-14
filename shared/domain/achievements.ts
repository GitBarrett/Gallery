import type { AchievementCategory, AchievementItem, AchievementsResponse } from '../contracts/achievements'

export interface AchievementDefinition {
  key: string
  category: AchievementCategory
  points: number
  target: number
}

export interface AchievementFacts {
  capturesCount: number
  likesReceived: number
  collectionsCount: number
  bestQualityRank: number // 0=none/normal, 1=uncommon, 2=rare, 3=epic, 4=legendary
  badges: ReadonlyMap<string, Date>
}

export const ACHIEVEMENT_CATALOG: readonly AchievementDefinition[] = [
  { key: 'first_shot', category: 'exploration', points: 10, target: 1 },
  { key: 'chronicler', category: 'exploration', points: 25, target: 10 },
  { key: 'archivist', category: 'exploration', points: 50, target: 50 },
  { key: 'uncommon_eye', category: 'rarity', points: 10, target: 1 },
  { key: 'epic_eye', category: 'rarity', points: 25, target: 1 },
  { key: 'legendary_shot', category: 'rarity', points: 50, target: 1 },
  { key: 'crowd_pleaser', category: 'social', points: 10, target: 25 },
  { key: 'renowned_photographer', category: 'social', points: 25, target: 150 },
  { key: 'curator', category: 'social', points: 10, target: 1 },
  { key: 'contest_participant', category: 'contests', points: 10, target: 1 },
  { key: 'contest_podium', category: 'contests', points: 25, target: 1 },
  { key: 'contest_champion', category: 'contests', points: 50, target: 1 },
  { key: 'ninja_looter', category: 'feats', points: 10, target: 1 },
  { key: 'supporter', category: 'feats', points: 25, target: 1 },
  { key: 'secret_keeper', category: 'feats', points: 50, target: 1 },
  { key: 'konami', category: 'feats', points: 10, target: 1 },
]

export function qualityRank(quality: string | null | undefined): number {
  if (quality === 'legendary') return 4
  if (quality === 'epic') return 3
  if (quality === 'rare') return 2
  if (quality === 'uncommon') return 1
  return 0
}

function firstBadgeDate(badges: ReadonlyMap<string, Date>, keys: string[]): Date | null {
  let earliest: Date | null = null
  for (const key of keys) {
    const dt = badges.get(key)
    if (dt && (!earliest || dt < earliest)) earliest = dt
  }
  return earliest
}

function evaluateRule(
  def: AchievementDefinition,
  facts: AchievementFacts,
): { progress: number; awardedAt: Date | null } {
  if (def.key === 'first_shot' || def.key === 'chronicler' || def.key === 'archivist') {
    return { progress: Math.min(facts.capturesCount, def.target), awardedAt: null }
  }
  if (def.key === 'crowd_pleaser' || def.key === 'renowned_photographer') {
    return { progress: Math.min(facts.likesReceived, def.target), awardedAt: null }
  }
  if (def.key === 'curator') {
    return { progress: Math.min(facts.collectionsCount, 1), awardedAt: null }
  }
  const rankNeeded: Record<string, number> = { uncommon_eye: 1, epic_eye: 3, legendary_shot: 4 }
  if (def.key in rankNeeded) {
    return { progress: facts.bestQualityRank >= rankNeeded[def.key]! ? 1 : 0, awardedAt: null }
  }
  if (def.key === 'contest_podium') {
    const dt = firstBadgeDate(facts.badges, ['contest_bronze', 'contest_silver', 'contest_champion'])
    return { progress: dt ? 1 : 0, awardedAt: dt }
  }
  const dt = facts.badges.get(def.key) ?? null
  return { progress: dt ? 1 : 0, awardedAt: dt }
}

export function evaluateAchievements(facts: AchievementFacts): AchievementsResponse {
  const items: AchievementItem[] = ACHIEVEMENT_CATALOG.map((def) => {
    const { progress, awardedAt } = evaluateRule(def, facts)
    const unlocked = progress >= def.target
    return {
      key: def.key,
      category: def.category,
      points: def.points,
      unlocked,
      progress,
      target: def.target,
      awardedAt: awardedAt ? awardedAt.toISOString() : null,
    }
  })

  const totalPoints = items.reduce((sum, item) => (item.unlocked ? sum + item.points : sum), 0)
  const unlockedCount = items.filter((item) => item.unlocked).length
  return { totalPoints, unlockedCount, totalCount: items.length, items }
}
