import type { Result } from '../../../../shared/domain/result'
import { AppError } from '../../../platform/http-errors'
import type { ContestError } from '../application/contests'

export function orThrow<R extends Result<unknown, ContestError>>(result: R): Extract<R, { ok: true }>['value'] {
  if (result.ok) return result.value as Extract<R, { ok: true }>['value']
  const error = result.error
  if (error.kind === 'forbidden') throw new AppError('FORBIDDEN', 'Forbidden', { reason: error.reason })
  if (error.kind === 'conflict') throw new AppError('CONFLICT', error.reason)
  if (error.kind === 'invalid')
    throw new AppError('VALIDATION_FAILED', `Invalid ${error.field}`, { field: error.field, reason: error.reason })
  throw new AppError('NOT_FOUND', 'Not found')
}
