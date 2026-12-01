import { DECISION_REASON, DECISIONS, MODERATION_RULES } from '../domain/moderation'
import { REPORT_REASONS, REPORT_TARGETS } from '../domain/reports'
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
