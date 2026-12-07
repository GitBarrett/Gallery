import { DECISION_REASON, DECISIONS, MODERATION_RULES, SUSPENSION_DAYS } from '../domain/moderation'
import { REPORT_REASONS, REPORT_TARGETS } from '../domain/reports'
import { SOCIAL_PLATFORMS } from '../domain/social-links'
import { z } from './zod'

/** GET /api/admin/moderation/queue (US-52.1): oldest first, with the automatic scores and the open reports. */
export const QueueItem = z.strictObject({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.uuid(),
  status: z.string(),
  author: z.string(),
  photoId: z.uuid().nullable(),
  text: z.string().nullable(),
  since: z.iso.datetime(),
  scores: z.record(z.string(), z.unknown()).nullable(),
  reports: z.array(
    z.strictObject({
      reason: z.enum(REPORT_REASONS),
      comment: z.string().nullable(),
      eligible: z.boolean(),
      createdAt: z.iso.datetime(),
    }),
  ),
  /** The social links of a reported profile (US-82.6). */
  links: z.array(z.strictObject({ platform: z.enum(SOCIAL_PLATFORMS), handle: z.string() })),
})
export type QueueItem = z.infer<typeof QueueItem>
export const QueueResponse = z.strictObject({ items: z.array(QueueItem) })
export type QueueResponse = z.infer<typeof QueueResponse>

const reason = z.string().trim().min(DECISION_REASON.min).max(DECISION_REASON.max)
const rule = z.enum(MODERATION_RULES)

/** POST /api/admin/moderation/decisions (US-52.2): the decision, its reason and the rule it applies. */
export const DecisionBody = z.discriminatedUnion('targetType', [
  z.strictObject({
    targetType: z.literal('photo'),
    targetId: z.uuid(),
    decision: z.enum(DECISIONS.photo),
    reason,
    rule,
  }),
  z.strictObject({
    targetType: z.literal('comment'),
    targetId: z.uuid(),
    decision: z.enum(DECISIONS.comment),
    reason,
    rule,
  }),
  z.strictObject({
    targetType: z.literal('profile'),
    targetId: z.uuid(),
    decision: z.enum(DECISIONS.profile),
    reason,
    rule,
  }),
])
export type DecisionBody = z.infer<typeof DecisionBody>

/** GET /api/admin/moderation/photos/{id} (US-52.6): a capture found from an email appeal, whatever its status. */
export const CaptureParams = z.strictObject({ id: z.uuid() })

/** POST /api/admin/moderation/undo (US-52.6): a removed capture published again, with the reason told to its author. */
export const UndoBody = z.strictObject({ photoId: z.uuid(), reason, rule })
export type UndoBody = z.infer<typeof UndoBody>

/** POST /api/admin/moderation/remove-link (US-82.6): a link judged abusive, with the reason told to the member. */
export const RemoveLinkBody = z.strictObject({ userId: z.uuid(), platform: z.enum(SOCIAL_PLATFORMS), reason, rule })
export type RemoveLinkBody = z.infer<typeof RemoveLinkBody>

/** POST /api/admin/moderation/sanctions (US-53.1): a warning, or a suspension of 1 to 90 days. */
export const SanctionBody = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('warning'), userId: z.uuid(), reason, rule }),
  z.strictObject({
    type: z.literal('suspension'),
    userId: z.uuid(),
    days: z.int().min(SUSPENSION_DAYS.min).max(SUSPENSION_DAYS.max),
    reason,
    rule,
  }),
])
export type SanctionBody = z.infer<typeof SanctionBody>

/** POST /api/admin/moderation/sanctions/lift (US-53.1): a suspension lifted before its end. */
export const LiftBody = z.strictObject({ userId: z.uuid(), reason })
export type LiftBody = z.infer<typeof LiftBody>

/** POST /api/admin/moderation/ban (US-53.3, US-53.4): an admin after the TOTP and a reauthentication < 5 min. */
export const BanBody = z.strictObject({ userId: z.uuid(), reason, rule })
export type BanBody = z.infer<typeof BanBody>

/** POST /api/appeals (US-52.5, v1.x, T-71): 20..2000 chars, 1 appeal per decision within 6 months. */
export const CreateAppealBody = z.strictObject({
  decisionId: z.uuid(),
  message: z.string().trim().min(20).max(2000),
})
export type CreateAppealBody = z.infer<typeof CreateAppealBody>

/** POST /api/admin/appeals/{id}/resolve (US-52.4, v1.x, T-71): handled by another moderator. */
export const ResolveAppealBody = z.strictObject({
  outcome: z.enum(['upheld', 'overturned']),
  reason: z.string().trim().min(5).max(500),
})
export type ResolveAppealBody = z.infer<typeof ResolveAppealBody>

export const AppealItem = z.strictObject({
  id: z.uuid(),
  decisionId: z.uuid(),
  userId: z.uuid(),
  message: z.string(),
  status: z.enum(['pending', 'upheld', 'overturned']),
  createdAt: z.iso.datetime(),
})
export type AppealItem = z.infer<typeof AppealItem>
