import type { Result } from '../../../../shared/domain/result'
import { AppError } from '../../../platform/http-errors'
import type { AdminSecretsError } from '../application/admin-secrets'
import type { SecretsError } from '../application/secrets'

export function orThrow<R extends Result<unknown, SecretsError | AdminSecretsError>>(
  result: R,
): Extract<R, { ok: true }>['value'] {
  if (result.ok) return result.value as Extract<R, { ok: true }>['value']
  const error = result.error
  if (error.kind === 'rate_limited') {
    throw new AppError('RATE_LIMITED', 'Too many requests', { retryAfterSeconds: error.retryAfterSeconds })
  }
  if (error.kind === 'forbidden') throw new AppError('FORBIDDEN', 'Forbidden', { reason: error.reason })
  if (error.kind === 'conflict') throw new AppError('CONFLICT', error.reason)
  throw new AppError('NOT_FOUND', 'Not found')
}
