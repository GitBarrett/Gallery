import { ok, type Result } from '../../../../shared/domain/result'
import { requireRole, type PolicyDenial } from '../domain/policies'

export interface AuditLogRecord {
  id: string
  actorId: string | null
  action: string
  targetType: string
  targetId: string
  before: unknown
  after: unknown
  createdAt: Date
}

export interface AuditReader {
  list(filters: { actorId?: string; action?: string; from?: Date; to?: Date }): Promise<AuditLogRecord[]>
}

/** Lists audit_log entries filtered by actor, action, and period (US-58.2); admin + MFA only. */
export const listAuditLog =
  (deps: { reader: AuditReader }) =>
  async (cmd: {
    actor: { role: 'user' | 'moderator' | 'admin'; mfaVerified: boolean }
    actorId?: string
    action?: string
    from?: Date
    to?: Date
  }): Promise<Result<AuditLogRecord[], PolicyDenial>> => {
    const allowed = requireRole(cmd.actor, 'admin')
    if (!allowed.ok) return allowed
    return ok(await deps.reader.list({ actorId: cmd.actorId, action: cmd.action, from: cmd.from, to: cmd.to }))
  }
