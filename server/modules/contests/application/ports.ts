import type { ContestCriteria } from '../../../../shared/contracts/contests'
import type { ContestLifecycleStatus } from '../domain/lifecycle'

export interface StoredContest {
  id: string
  slug: string
  titleEn: string
  titleFr: string
  descriptionEn: string
  descriptionFr: string
  theme: string
  bannerPhotoId: string | null
  bannerLuminance: number | null
  criteria: ContestCriteria
  blindVote: boolean
  status: ContestLifecycleStatus
  startsAt: Date
  endsAt: Date
  extendedOnce: boolean
  judgingEndsAt: Date | null
  closedAt: Date | null
  cancelledAt: Date | null
  cancelReason: string | null
  createdBy: string | null // null once the author's account is deleted (set null)
  entriesCount: number
  winner?: { photoId: string; title: string; username: string } | null
}

export interface ContestsRepository {
  listAll(): Promise<StoredContest[]>
  listPublic(): Promise<StoredContest[]>
  findById(id: string): Promise<StoredContest | null>
  findBySlug(slug: string): Promise<StoredContest | null>
  create(input: {
    slug: string
    titleEn: string
    titleFr: string
    descriptionEn: string
    descriptionFr: string
    theme: string
    bannerPhotoId: string | null
    bannerLuminance: number | null
    criteria: ContestCriteria
    blindVote: boolean
    startsAt: Date
    endsAt: Date
    createdBy: string
  }): Promise<StoredContest>
  publish(id: string): Promise<StoredContest | null>
  update(
    id: string,
    patch: {
      titleEn?: string
      titleFr?: string
      descriptionEn?: string
      descriptionFr?: string
      theme?: string
      bannerPhotoId?: string | null
      bannerLuminance?: number | null
      criteria?: ContestCriteria
      blindVote?: boolean
      startsAt?: Date
      endsAt?: Date
    },
  ): Promise<StoredContest | null>
  /** Cancels a non-closed contest and releases its active entries, returning affected participant userIds. */
  cancel(id: string, reason: string, at: Date): Promise<{ contest: StoredContest; participantIds: string[] } | null>
  /** Atomic conditional transitions for the lifecycle cron (US-44.4 idempotency). */
  listPendingLifecycle(): Promise<StoredContest[]>
  transitionOpen(id: string): Promise<boolean>
  transitionExtend(id: string, newEndsAt: Date): Promise<{ applied: boolean; participantIds: string[] }>
  transitionJudging(id: string, judgingEndsAt: Date): Promise<boolean>
  transitionClose(id: string, closedAt: Date): Promise<{ applied: boolean; participantIds: string[] }>
  /** Active members subscribed to contest notifications (US-40.4). */
  contestSubscriberIds(): Promise<string[]>
  /** Winning contest metadata for a capture (US-45.3), or null. */
  findWinnerContestByPhoto(photoId: string): Promise<{ slug: string; titleEn: string; titleFr: string } | null>
}

export interface MemberContestProfile {
  createdAt: Date
  contestBanUntil: Date | null
}

export interface MemberPhotoCandidate {
  id: string
  userId: string
  title: string
  status: string
  zoneId: string | null
  gameVersionId: string
  publishedAt: Date | null
}

export interface ContestEntryRow {
  id: string
  photoId: string | null
  photoRemoved: boolean
  title: string | null
  authorUsername: string
  score: number
  rank: number | null
  submittedAt: Date
}

export interface ContestEntriesRepository {
  findContestBySlug(slug: string): Promise<StoredContest | null>
  memberProfile(userId: string): Promise<MemberContestProfile | null>
  hasActiveEntry(contestId: string, userId: string): Promise<boolean>
  listMemberPhotos(userId: string): Promise<MemberPhotoCandidate[]>
  activeEnteredPhotoIds(userId: string): Promise<Set<string>>
  findPhoto(photoId: string): Promise<MemberPhotoCandidate | null>
  createEntry(contestId: string, userId: string, photoId: string): Promise<void>
  withdrawActiveEntry(contestId: string, userId: string): Promise<boolean>
  listContestEntries(contestId: string): Promise<ContestEntryRow[]>
}

export interface ContestScoringRepository {
  findOpenEntryForPhoto(photoId: string): Promise<{ contestId: string; entryId: string } | null>
  upsertLikeSignal(input: { contestId: string; entryId: string; userId: string; ipHash: string }): Promise<void>
  listOpenContestsWithEntries(): Promise<
    Array<{ id: string; startsAt: Date; entries: Array<{ id: string; submittedAt: Date }> }>
  >
  listEntrySignals(entryId: string): Promise<Array<{ likerCreatedAt: Date; likerStatus: string; ipHash: string }>>
  saveEntryScores(rows: Array<{ id: string; score: number; rank: number; cheatAlert: boolean }>): Promise<void>
  purgeClosedSignalsBefore(closedBefore: Date): Promise<void>
  disqualifyEntry(contestId: string, entryId: string, reason: string): Promise<{ userId: string } | null>
  countDisqualifications(userId: string): Promise<number>
  setContestBanUntil(userId: string, until: Date): Promise<void>
}
