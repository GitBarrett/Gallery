import { AuditQuery, type AuditResponse } from '../../../../shared/contracts/admin'
import { orThrow, type AuditLogRecord } from '../../../modules/identity'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event): Promise<AuditResponse> => {
  const { container, actor } = await requireContext(event)
  const { actorId, action, from, to } = await getValidatedQuery(event, AuditQuery.parse)
  const entries: AuditLogRecord[] = orThrow(
    await container.identity.listAuditLog({
      actor,
      actorId,
      action,
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    }),
  )
  return { entries: entries.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })) }
})
