import { BUG_REPORT_CATEGORIES } from '../domain/feedback'
import { z } from './zod'

/** POST /api/bug-reports (US-60): text fields parsed from multipart/form-data or application/json. */
export const BugReportFields = z.strictObject({
  category: z.enum(BUG_REPORT_CATEGORIES),
  body: z.string().max(10_000),
  turnstileToken: z.string().max(2048),
  pageUrl: z.string().trim().max(2048).optional(),
  honeypot: z.string().max(512).optional(),
  elapsedMs: z.coerce.number().int().min(0).max(86_400_000).default(0),
})
export type BugReportFields = z.infer<typeof BugReportFields>

/** POST /api/bug-reports response (neutral for bots per US-60.4). */
export const BugReportResponse = z.strictObject({
  reference: z.string(),
})
export type BugReportResponse = z.infer<typeof BugReportResponse>

/** GET /api/bug-reports/status (US-60.2, US-60.3, US-60.8): eligibility and hourly quota on form open. */
export const BugReportStatusResponse = z.strictObject({
  blocked: z.boolean(),
  allowedCategories: z.array(z.enum(BUG_REPORT_CATEGORIES)),
  remainingHour: z.number().int().min(0),
  hourlyLimit: z.number().int().min(1),
  retryAfterSeconds: z.number().int().min(1).optional(),
})
export type BugReportStatusResponse = z.infer<typeof BugReportStatusResponse>

export const AdminBugReportParams = z.strictObject({ id: z.uuid() })

export const AdminBugReportsResponse = z.strictObject({
  items: z.array(
    z.strictObject({
      id: z.uuid(),
      userId: z.uuid().nullable(),
      category: z.enum(BUG_REPORT_CATEGORIES),
      body: z.string(),
      status: z.enum(['queued', 'sent', 'duplicate', 'spam', 'held']),
      duplicateOf: z.uuid().nullable(),
      githubIssueNumber: z.number().int().nullable(),
      createdAt: z.iso.datetime(),
    }),
  ),
})
export type AdminBugReportsResponse = z.infer<typeof AdminBugReportsResponse>
