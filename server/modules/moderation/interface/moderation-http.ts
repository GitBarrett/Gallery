import type { Result } from '../../../../shared/domain/result'
import { AppError } from '../../../platform/http-errors'
import type { AppealError } from '../application/appeals'
import type { ModerationError } from '../application/reports'

export function orThrow<R extends Result<unknown, ModerationError | AppealError>>(
  result: R,
): Extract<R, { ok: true }>['value'] {
  if (result.ok) return result.value as Extract<R, { ok: true }>['value']
  const error = result.error
  if (error.kind === 'rate_limited')
    throw new AppError('RATE_LIMITED', 'Too many reports', { retryAfterSeconds: error.retryAfterSeconds })
  if (error.kind === 'forbidden') throw new AppError('FORBIDDEN', 'Forbidden', { reason: error.reason })
  if (error.kind === 'invalid')
    throw new AppError('VALIDATION_FAILED', `Invalid ${error.field}`, { field: error.field, reason: error.reason })
  if (error.kind === 'conflict') throw new AppError('CONFLICT', error.reason, { reason: error.reason })
  throw new AppError('NOT_FOUND', 'Not found')
}
