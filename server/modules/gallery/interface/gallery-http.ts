import type { Result } from '../../../../shared/domain/result'
import { AppError } from '../../../platform/http-errors'
import type { GalleryError } from '../application/grid'
import type { QuestHighlightError } from '../application/quest-highlight'

/** Business error of a gallery use case → common HTTP error; a success returns its value. */
export function orThrow<R extends Result<unknown, GalleryError>>(result: R): Extract<R, { ok: true }>['value'] {
  if (result.ok) return result.value as Extract<R, { ok: true }>['value']
  const error = result.error
  if (error.kind === 'not_found') throw new AppError('NOT_FOUND', 'Not found')
  throw new AppError('VALIDATION_FAILED', `Invalid ${error.field}`, { field: error.field, reason: error.reason })
}

/** The quest highlight use case (US-81.9): permission and conflict errors become the common HTTP errors. */
export function orThrowQuestHighlight<R extends Result<unknown, QuestHighlightError>>(
  result: R,
): Extract<R, { ok: true }>['value'] {
  if (result.ok) return result.value as Extract<R, { ok: true }>['value']
  const error = result.error
  if (error.kind === 'not_found') throw new AppError('NOT_FOUND', 'Not found')
  if (error.kind === 'forbidden') throw new AppError('FORBIDDEN', 'Forbidden', { reason: error.reason })
  if (error.kind === 'conflict') throw new AppError('CONFLICT', error.reason)
  throw new AppError('VALIDATION_FAILED', 'Invalid request')
}
