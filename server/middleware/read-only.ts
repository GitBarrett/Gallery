import { getContext } from '../platform/auth-context'
import { AppError } from '../platform/http-errors'
import { blockableInReadOnly } from '../platform/read-only'

// Maintenance (features.readonly, US-56.3, incident runbook): every /api mutation answers 503, except for admins.
// The settings are read only for mutations (60 s cache), the session only when maintenance is on.
export default defineEventHandler(async (event) => {
  if (!blockableInReadOnly(event.method, event.path)) return
  if (!(await event.context.container.settings())['features.readonly']) return
  if ((await getContext(event)).actor?.role === 'admin') return
  throw new AppError('READ_ONLY', 'The site is read-only during maintenance')
})
