export type MemberIneligibleReason = 'unverified' | 'account_too_new' | 'suspended' | 'contest_banned'
export type CaptureIneligibleReason = 'not_published' | 'zone' | 'version' | 'date' | 'already_entered'

export interface EligibilityCriteria {
  zoneId?: string | null
  gameVersionId?: string | null
  minPublishedAt?: string | null
  maxPublishedAt?: string | null
}

export const MIN_CONTEST_ACCOUNT_AGE_DAYS = 7
const DAY_MS = 24 * 60 * 60_000

export function checkMemberEligibility(input: {
  emailVerified: boolean
  status: string
  createdAt: Date
  contestBanUntil: Date | null
  now: Date
}): { eligible: true } | { eligible: false; reason: MemberIneligibleReason } {
  if (!input.emailVerified) return { eligible: false, reason: 'unverified' }
  if (input.status === 'suspended' || input.status === 'banned') return { eligible: false, reason: 'suspended' }
  if (input.contestBanUntil && input.contestBanUntil.getTime() > input.now.getTime()) {
    return { eligible: false, reason: 'contest_banned' }
  }
  if (input.now.getTime() - input.createdAt.getTime() < MIN_CONTEST_ACCOUNT_AGE_DAYS * DAY_MS) {
    return { eligible: false, reason: 'account_too_new' }
  }
  return { eligible: true }
}

function dateOutOfRange(publishedAt: Date, criteria: EligibilityCriteria): boolean {
  if (criteria.minPublishedAt && publishedAt < new Date(criteria.minPublishedAt)) return true
  if (criteria.maxPublishedAt && publishedAt > new Date(criteria.maxPublishedAt)) return true
  return false
}

export function checkCaptureEligibility(input: {
  photo: {
    id: string
    status: string
    zoneId: string | null
    gameVersionId: string
    publishedAt: Date | null
  }
  criteria: EligibilityCriteria
  alreadyEnteredIds: ReadonlySet<string>
}): { eligible: true } | { eligible: false; reason: CaptureIneligibleReason } {
  if (input.photo.status !== 'published' || !input.photo.publishedAt) {
    return { eligible: false, reason: 'not_published' }
  }
  if (input.alreadyEnteredIds.has(input.photo.id)) {
    return { eligible: false, reason: 'already_entered' }
  }
  if (input.criteria.zoneId && input.photo.zoneId !== input.criteria.zoneId) {
    return { eligible: false, reason: 'zone' }
  }
  if (input.criteria.gameVersionId && input.photo.gameVersionId !== input.criteria.gameVersionId) {
    return { eligible: false, reason: 'version' }
  }
  if (dateOutOfRange(input.photo.publishedAt, input.criteria)) {
    return { eligible: false, reason: 'date' }
  }
  return { eligible: true }
}
