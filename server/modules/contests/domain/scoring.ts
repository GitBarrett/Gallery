import { createHmac } from 'node:crypto'

const DAY_MS = 24 * 60 * 60_000
export const MIN_SIGNAL_LIKES = 10
export const NEW_ACCOUNT_RATIO_THRESHOLD = 0.3
export const SAME_IP_RATIO_THRESHOLD = 0.2
export const SIGNAL_RETENTION_DAYS = 30
export const TWO_STRIKE_BAN_DAYS = 90

/**
 * Truncates IPv6 addresses to their /64 network prefix (first 4 hextets); IPv4 addresses are kept verbatim.
 * Ensures anti-cheat IP grouping works on /64 residential IPv6 blocks (US-43.1, T-64c).
 */
export function normalizeIpPrefix(ip: string): string {
  const trimmed = ip.trim().toLowerCase()
  if (!trimmed.includes(':')) return trimmed
  const clean = trimmed.replace(/^::ffff:/, '')
  if (!clean.includes(':')) return clean
  const [left = '', right] = clean.split('::')
  const leftParts = left ? left.split(':').filter(Boolean) : []
  const rightParts = right ? right.split(':').filter(Boolean) : []
  const missing = Math.max(0, 8 - (leftParts.length + rightParts.length))
  const full = [...leftParts, ...Array<string>(missing).fill('0'), ...rightParts].slice(0, 8)
  return full
    .slice(0, 4)
    .map((h) => h.padStart(4, '0'))
    .join(':')
}

/** Per-contest HMAC of the normalized IP prefix: key derived from CONTEST_IP_KEY + contestId (T-64c). */
export function contestIpHash(ip: string, contestId: string, contestIpKey: string): string {
  const contestKey = createHmac('sha256', contestIpKey).update(`contest:${contestId}`).digest()
  return createHmac('sha256', contestKey).update(normalizeIpPrefix(ip)).digest('hex')
}

export interface LikeSignalInput {
  likerCreatedAt: Date
  likerStatus: string
  ipHash: string
}

/**
 * US-42.2: ignores likes from accounts < 7 days old, suspended, or banned.
 * US-43.1: raises cheat alert only when >= 10 counted likes and (> 30% created after contest start OR > 20% same IP).
 */
export function evaluateEntrySignals(input: {
  contestStartsAt: Date
  now: Date
  signals: readonly LikeSignalInput[]
}): { score: number; cheatAlert: boolean } {
  const sevenDaysAgo = input.now.getTime() - 7 * DAY_MS
  const counted = input.signals.filter((s) => s.likerStatus === 'active' && s.likerCreatedAt.getTime() <= sevenDaysAgo)
  const score = counted.length
  if (score < MIN_SIGNAL_LIKES) return { score, cheatAlert: false }

  const newAccounts = counted.filter((s) => s.likerCreatedAt.getTime() > input.contestStartsAt.getTime()).length
  if (newAccounts / score > NEW_ACCOUNT_RATIO_THRESHOLD) {
    return { score, cheatAlert: true }
  }

  const byIp = new Map<string, number>()
  for (const s of counted) {
    const next = (byIp.get(s.ipHash) ?? 0) + 1
    if (next / score > SAME_IP_RATIO_THRESHOLD) {
      return { score, cheatAlert: true }
    }
    byIp.set(s.ipHash, next)
  }

  return { score, cheatAlert: false }
}

/** US-42.3: ranks entries by score DESC, earliest submittedAt ASC on ties. */
export function rankContestEntries<T extends { id: string; score: number; submittedAt: Date }>(
  entries: readonly T[],
): Array<T & { rank: number }> {
  const sorted = [...entries].sort(
    (a, b) => b.score - a.score || a.submittedAt.getTime() - b.submittedAt.getTime() || a.id.localeCompare(b.id),
  )
  return sorted.map((entry, idx) => ({ ...entry, rank: idx + 1 }))
}
