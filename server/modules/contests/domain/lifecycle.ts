export type ContestLifecycleStatus = 'draft' | 'scheduled' | 'open' | 'judging' | 'closed' | 'cancelled'

export const MIN_CONTEST_DAYS = 7
export const MAX_CONTEST_DAYS = 30
export const MAX_BANNER_LUMINANCE = 0.6
export const MIN_ENTRIES_NORMAL = 10
export const MIN_ENTRIES_EXTENDED = 3
export const EXTENSION_DAYS = 7
export const JUDGING_HOURS = 48

const DAY_MS = 24 * 60 * 60_000
const HOUR_MS = 60 * 60_000

export type ContestValidationError =
  { field: 'dates'; reason: 'duration_out_of_range' } | { field: 'bannerLuminance'; reason: 'luminance_too_high' }

/** US-40.2: duration must be 7–30 days; banner luminance (when given) must be <= 0.6. */
export function validateContestCreation(input: {
  startsAt: Date
  endsAt: Date
  bannerLuminance?: number | null
}): ContestValidationError | null {
  const durationMs = input.endsAt.getTime() - input.startsAt.getTime()
  if (durationMs < MIN_CONTEST_DAYS * DAY_MS || durationMs > MAX_CONTEST_DAYS * DAY_MS) {
    return { field: 'dates', reason: 'duration_out_of_range' }
  }
  if (input.bannerLuminance != null && input.bannerLuminance > MAX_BANNER_LUMINANCE) {
    return { field: 'bannerLuminance', reason: 'luminance_too_high' }
  }
  return null
}

/** US-40.3: on an open contest, criteria/startsAt cannot change and endsAt cannot move earlier. */
export function validateOpenContestUpdate(
  existing: { endsAt: Date; criteria: unknown; blindVote: boolean },
  patch: { startsAt?: Date; endsAt?: Date; criteria?: unknown; blindVote?: boolean; bannerLuminance?: number | null },
): { field: string; reason: string } | null {
  if (patch.criteria !== undefined && JSON.stringify(patch.criteria) !== JSON.stringify(existing.criteria)) {
    return { field: 'criteria', reason: 'locked_while_open' }
  }
  if (patch.startsAt !== undefined) {
    return { field: 'startsAt', reason: 'locked_while_open' }
  }
  if (patch.blindVote !== undefined && patch.blindVote !== existing.blindVote) {
    return { field: 'blindVote', reason: 'locked_while_open' }
  }
  if (patch.endsAt && patch.endsAt.getTime() < existing.endsAt.getTime()) {
    return { field: 'endsAt', reason: 'cannot_shorten_open_contest' }
  }
  if (patch.bannerLuminance != null && patch.bannerLuminance > MAX_BANNER_LUMINANCE) {
    return { field: 'bannerLuminance', reason: 'luminance_too_high' }
  }
  return null
}

export type LifecycleTransition =
  | { action: 'open' }
  | { action: 'start_judging'; judgingEndsAt: Date }
  | { action: 'extend'; newEndsAt: Date }
  | { action: 'close_without_podium'; closedAt: Date }
  | { action: 'close_with_podium'; closedAt: Date }

function openTransition(
  contest: { endsAt: Date; extendedOnce: boolean },
  activeEntriesCount: number,
  now: Date,
): LifecycleTransition | null {
  if (now.getTime() < contest.endsAt.getTime()) return null
  if (activeEntriesCount >= MIN_ENTRIES_NORMAL) {
    return { action: 'start_judging', judgingEndsAt: new Date(now.getTime() + JUDGING_HOURS * HOUR_MS) }
  }
  if (!contest.extendedOnce) {
    return { action: 'extend', newEndsAt: new Date(contest.endsAt.getTime() + EXTENSION_DAYS * DAY_MS) }
  }
  if (activeEntriesCount < MIN_ENTRIES_EXTENDED) {
    return { action: 'close_without_podium', closedAt: now }
  }
  return { action: 'start_judging', judgingEndsAt: new Date(now.getTime() + JUDGING_HOURS * HOUR_MS) }
}

/**
 * Pure state machine for the contest cron (US-40.4, US-44.1–US-44.4).
 * Returns null when no transition applies, ensuring idempotence when executed repeatedly.
 */
export function nextLifecycleStep(
  contest: {
    status: ContestLifecycleStatus
    startsAt: Date
    endsAt: Date
    extendedOnce: boolean
    judgingEndsAt: Date | null
  },
  activeEntriesCount: number,
  now: Date,
): LifecycleTransition | null {
  if (contest.status === 'scheduled' && now.getTime() >= contest.startsAt.getTime()) {
    return { action: 'open' }
  }
  if (contest.status === 'open') {
    return openTransition(contest, activeEntriesCount, now)
  }
  if (contest.status === 'judging' && contest.judgingEndsAt && now.getTime() >= contest.judgingEndsAt.getTime()) {
    return { action: 'close_with_podium', closedAt: now }
  }
  return null
}
