import { BugReportFields } from '../../../../shared/contracts/feedback'
import type { Result } from '../../../../shared/domain/result'
import { AppError } from '../../../platform/http-errors'
import type { AdminBugReportsError } from '../application/admin-bug-reports'
import type { FeedbackError, ScreenshotInput } from '../application/submit-bug-report'

const TEXT_FIELDS = ['category', 'body', 'pageUrl', 'turnstileToken', 'honeypot', 'elapsedMs'] as const
const decoder = new TextDecoder()

export interface MultipartPart {
  name?: string
  filename?: string
  data: Uint8Array
  type?: string
}

export function parseBugReportMultipart(parts: MultipartPart[] | undefined): {
  fields: BugReportFields
  screenshot?: ScreenshotInput
} {
  if (!parts) throw new AppError('VALIDATION_FAILED', 'Invalid multipart payload')
  const raw: Record<string, string> = {}
  let screenshot: ScreenshotInput | undefined
  for (const part of parts) {
    if (part.name === 'screenshot' && (part.filename || part.data.length > 0)) {
      screenshot = { bytes: new Uint8Array(part.data), declaredType: part.type }
    } else if (part.name && (TEXT_FIELDS as readonly string[]).includes(part.name)) {
      raw[part.name] = decoder.decode(part.data)
    }
  }
  const parsed = BugReportFields.safeParse(raw)
  if (!parsed.success) throw new AppError('VALIDATION_FAILED', 'Invalid bug report payload')
  return { fields: parsed.data, screenshot }
}

export function parseBugReportJson(raw: unknown): { fields: BugReportFields; screenshot?: ScreenshotInput } {
  if (!raw || typeof raw !== 'object') throw new AppError('VALIDATION_FAILED', 'Invalid bug report payload')
  const parsed = BugReportFields.safeParse(raw)
  if (!parsed.success) throw new AppError('VALIDATION_FAILED', 'Invalid bug report payload')
  return { fields: parsed.data }
}

export function orThrow<R extends Result<unknown, FeedbackError>>(result: R): Extract<R, { ok: true }>['value'] {
  if (result.ok) return result.value as Extract<R, { ok: true }>['value']
  const error = result.error
  if (error.kind === 'rate_limited')
    throw new AppError('RATE_LIMITED', 'Too many bug reports', { retryAfterSeconds: error.retryAfterSeconds })
  if (error.kind === 'forbidden') throw new AppError('FORBIDDEN', 'Forbidden', { reason: error.reason })
  if (error.kind === 'too_large') throw new AppError('PAYLOAD_TOO_LARGE', 'Screenshot exceeds 5 MB')
  throw new AppError('VALIDATION_FAILED', 'Invalid bug report', { field: error.field, reason: error.reason })
}

export function adminOrThrow<R extends Result<unknown, AdminBugReportsError>>(
  result: R,
): Extract<R, { ok: true }>['value'] {
  if (result.ok) return result.value as Extract<R, { ok: true }>['value']
  const error = result.error
  if (error.kind === 'forbidden') throw new AppError('FORBIDDEN', 'Forbidden', { reason: error.reason })
  throw new AppError('NOT_FOUND', 'Not found')
}
