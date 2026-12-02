import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import { requireRole, type PolicyDenial } from '../../identity'
import type { BugReportRecord, BugReportRepository } from './ports'

type AdminActor = { id: string; role: 'user' | 'moderator' | 'admin'; mfaVerified: boolean }
export type AdminBugReportsError = PolicyDenial | { kind: 'not_found' }

export const listAdminBugReports =
  (deps: { repo: Pick<BugReportRepository, 'listRecent'> }) =>
  async (cmd: {
    actor: Pick<AdminActor, 'role' | 'mfaVerified'>
  }): Promise<Result<BugReportRecord[], AdminBugReportsError>> => {
    const allowed = requireRole(cmd.actor, 'admin')
    if (!allowed.ok) return allowed
    return ok((await deps.repo.listRecent?.(100)) ?? [])
  }

export const markBugReportSpam =
  (deps: { repo: Pick<BugReportRepository, 'markSpam'>; clock: Clock }) =>
  async (cmd: { actor: AdminActor; id: string }): Promise<Result<void, AdminBugReportsError>> => {
    const allowed = requireRole(cmd.actor, 'admin')
    if (!allowed.ok) return allowed
    const found = await deps.repo.markSpam?.(cmd.id, cmd.actor.id, deps.clock.now())
    if (!found) return err({ kind: 'not_found' })
    return ok(undefined)
  }
