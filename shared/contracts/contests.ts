import { z } from './zod'

export const CONTEST_STATUSES = ['draft', 'scheduled', 'open', 'judging', 'closed', 'cancelled'] as const
export type ContestStatus = (typeof CONTEST_STATUSES)[number]

export const ContestCriteria = z.strictObject({
  zoneId: z.uuid().nullable().optional(),
  gameVersionId: z.uuid().nullable().optional(),
  minPublishedAt: z.iso.datetime().nullable().optional(),
  maxPublishedAt: z.iso.datetime().nullable().optional(),
})
export type ContestCriteria = z.infer<typeof ContestCriteria>

/** POST /api/admin/contests (US-40.1, US-40.2, T-64a). */
export const CreateContestBody = z.strictObject({
  slug: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .regex(/^[a-z0-9-]+$/),
  titleEn: z.string().trim().min(2).max(120),
  titleFr: z.string().trim().min(2).max(120),
  descriptionEn: z.string().trim().min(10).max(2000),
  descriptionFr: z.string().trim().min(10).max(2000),
  theme: z.string().trim().min(2).max(120),
  bannerPhotoId: z.uuid().nullable().optional(),
  bannerLuminance: z.number().min(0).max(1).nullable().optional(),
  criteria: ContestCriteria.default({}),
  blindVote: z.boolean().default(false),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
})
export type CreateContestBody = z.infer<typeof CreateContestBody>

/** PATCH /api/admin/contests/{id} (US-40.3, T-64a). */
export const UpdateContestBody = z.strictObject({
  titleEn: z.string().trim().min(2).max(120).optional(),
  titleFr: z.string().trim().min(2).max(120).optional(),
  descriptionEn: z.string().trim().min(10).max(2000).optional(),
  descriptionFr: z.string().trim().min(10).max(2000).optional(),
  theme: z.string().trim().min(2).max(120).optional(),
  bannerPhotoId: z.uuid().nullable().optional(),
  bannerLuminance: z.number().min(0).max(1).nullable().optional(),
  criteria: ContestCriteria.optional(),
  blindVote: z.boolean().optional(),
  startsAt: z.iso.datetime().optional(),
  endsAt: z.iso.datetime().optional(),
})
export type UpdateContestBody = z.infer<typeof UpdateContestBody>

/** POST /api/admin/contests/{id}/cancel (US-46.1, T-64a). */
export const CancelContestBody = z.strictObject({
  reason: z.string().trim().min(5).max(500),
})
export type CancelContestBody = z.infer<typeof CancelContestBody>

export const ContestSummary = z.strictObject({
  id: z.uuid(),
  slug: z.string(),
  titleEn: z.string(),
  titleFr: z.string(),
  descriptionEn: z.string(),
  descriptionFr: z.string(),
  theme: z.string(),
  bannerPhotoId: z.uuid().nullable(),
  blindVote: z.boolean(),
  status: z.enum(CONTEST_STATUSES),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  extendedOnce: z.boolean(),
  judgingEndsAt: z.iso.datetime().nullable(),
  closedAt: z.iso.datetime().nullable(),
  cancelledAt: z.iso.datetime().nullable(),
  cancelReason: z.string().nullable(),
  entriesCount: z.int().min(0),
  winner: z
    .strictObject({
      photoId: z.uuid(),
      title: z.string(),
      username: z.string(),
    })
    .nullable()
    .optional(),
})
export type ContestSummary = z.infer<typeof ContestSummary>

export const ContestWinnerForPhotoResponse = z.strictObject({
  contest: z
    .strictObject({
      slug: z.string(),
      titleEn: z.string(),
      titleFr: z.string(),
    })
    .nullable(),
})
export type ContestWinnerForPhotoResponse = z.infer<typeof ContestWinnerForPhotoResponse>

export const ContestsListResponse = z.strictObject({
  items: z.array(ContestSummary),
})
export type ContestsListResponse = z.infer<typeof ContestsListResponse>

export const MEMBER_INELIGIBLE_REASONS = ['unverified', 'account_too_new', 'suspended', 'contest_banned'] as const
export type MemberIneligibleReason = (typeof MEMBER_INELIGIBLE_REASONS)[number]

export const CAPTURE_INELIGIBLE_REASONS = ['not_published', 'zone', 'version', 'date', 'already_entered'] as const
export type CaptureIneligibleReason = (typeof CAPTURE_INELIGIBLE_REASONS)[number]

export const SubmitContestEntryBody = z.strictObject({
  photoId: z.uuid(),
})
export type SubmitContestEntryBody = z.infer<typeof SubmitContestEntryBody>

export const EligibleCapture = z.strictObject({
  id: z.uuid(),
  title: z.string(),
  eligible: z.boolean(),
  reason: z.enum(CAPTURE_INELIGIBLE_REASONS).nullable(),
})
export type EligibleCapture = z.infer<typeof EligibleCapture>

export const ContestEligibilityResponse = z.strictObject({
  memberEligible: z.boolean(),
  memberReason: z.enum(MEMBER_INELIGIBLE_REASONS).nullable(),
  hasActiveEntry: z.boolean(),
  captures: z.array(EligibleCapture),
})
export type ContestEligibilityResponse = z.infer<typeof ContestEligibilityResponse>

export const ContestEntryView = z.strictObject({
  id: z.uuid(),
  photoId: z.uuid().nullable(),
  photoRemoved: z.boolean(),
  title: z.string().nullable(),
  author: z.strictObject({ username: z.string() }),
  score: z.int().min(0).nullable(),
  rank: z.int().min(1).nullable(),
  submittedAt: z.iso.datetime(),
})
export type ContestEntryView = z.infer<typeof ContestEntryView>

export const ContestEntriesResponse = z.strictObject({
  blindVote: z.boolean(),
  items: z.array(ContestEntryView),
})
export type ContestEntriesResponse = z.infer<typeof ContestEntriesResponse>
