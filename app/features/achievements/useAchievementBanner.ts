// Detects newly unlocked achievements for a signed-in member and queues WoW-style earned banners.
import type { AchievementItem } from '~~/shared/contracts/achievements'
import { api } from '~/services/api'

const queue = ref<AchievementItem[]>([])
const active = computed(() => queue.value[0] ?? null)
let timer: ReturnType<typeof setTimeout> | null = null

function storageKey(userId: string): string {
  return `ls:achievements:${userId}`
}

function readSeen(userId: string): Set<string> | null {
  if (!import.meta.client) return null
  try {
    const raw = localStorage.getItem(storageKey(userId))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : null
  } catch {
    return null
  }
}

function writeSeen(userId: string, keys: string[]): void {
  if (!import.meta.client) return
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(keys))
  } catch {
    // ignore storage quota errors
  }
}

function scheduleDismiss(): void {
  if (timer) clearTimeout(timer)
  if (!queue.value.length) return
  timer = setTimeout(() => {
    dismissAchievementToast()
  }, 6000)
}

export function dismissAchievementToast(): void {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  if (queue.value.length > 0) {
    queue.value = queue.value.slice(1)
    if (queue.value.length > 0) scheduleDismiss()
  }
}

export function enqueueAchievementToast(item: AchievementItem): void {
  if (queue.value.some((q) => q.key === item.key)) return
  queue.value = [...queue.value, item]
  if (queue.value.length === 1) scheduleDismiss()
}

export async function checkNewlyEarnedAchievements(userId: string | undefined, enabled: boolean): Promise<void> {
  if (!import.meta.client || !userId || !enabled) return
  try {
    const res = await api.achievements()
    const unlocked = res.items.filter((i) => i.unlocked)
    const unlockedKeys = unlocked.map((i) => i.key)
    const seen = readSeen(userId)
    if (!seen) {
      writeSeen(userId, unlockedKeys)
      return
    }
    const newlyEarned = unlocked.filter((i) => !seen.has(i.key))
    if (newlyEarned.length > 0) {
      writeSeen(userId, unlockedKeys)
      for (const item of newlyEarned) enqueueAchievementToast(item)
    }
  } catch {
    // silent: never interrupt UX if background check fails
  }
}

export function useAchievementBanner() {
  return {
    active,
    dismiss: dismissAchievementToast,
    check: checkNewlyEarnedAchievements,
  }
}
