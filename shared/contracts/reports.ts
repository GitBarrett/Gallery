import { REPORT_REASONS, REPORT_TARGETS } from '../domain/reports'
import { z } from './zod'

/** POST /api/reports (US-51.1): report a capture, comment, or profile. */
export const ReportBody = z.strictObject({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.uuid(),
  reason: z.enum(REPORT_REASONS),
  comment: z.string().trim().max(2000).optional(),
})
export type ReportBody = z.infer<typeof ReportBody>
