import { getContext } from '../platform/auth-context'
import { AppError } from '../platform/http-errors'
import { blockableInReadOnly } from '../platform/read-only'

// Maintenance (features.readonly, US-56.3, incident runbook): every /api mutation answers 503, except for admins.
// The flag is read on the request's own connection, at most once a minute per isolate; the session only while
// maintenance is on.
const TTL_MS = 60_000
let cached: { on: boolean; until: number } | undefined

export default defineEventHandler(async (event) => {
  if (!blockableInReadOnly(event.method, event.path)) return
  const now = Date.now()
  if (!cached || now >= cached.until) cached = { on: await event.context.container.readOnlyFlag(), until: now + TTL_MS }
  if (!cached.on) return
  if ((await getContext(event)).actor?.role === 'admin') return
  throw new AppError('READ_ONLY', 'The site is read-only during maintenance')
})
