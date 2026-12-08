import type { Result } from '../../../../shared/domain/result'
import { AppError } from '../../../platform/http-errors'
import type { AchievementsError } from '../application/achievements'

export function orThrow<T>(result: Result<T, AchievementsError>): T {
  if (result.ok) return result.value
  throw new AppError('NOT_FOUND', 'Not found')
}
