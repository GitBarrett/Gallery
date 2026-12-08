import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import { requireRole, type PolicyDenial } from '../domain/policies'
import type { Actor } from './ports'
import { TERMS_VERSION } from './signup'

export const MIN_TERMS_NOTICE_DAYS = 15
const DAY_MS = 24 * 60 * 60_000

export type LegalVersionError =
  | PolicyDenial
  | { kind: 'invalid'; field: string; reason: string }
  | { kind: 'conflict'; reason: string }
  | { kind: 'not_found' }

export interface StoredLegalVersion {
  version: string
  summaryEn: string
  summaryFr: string
  effectiveAt: Date
}

export interface LegalVersionsRepository {
  listAll(): Promise<StoredLegalVersion[]>
  findByVersion(version: string): Promise<StoredLegalVersion | null>
  create(input: StoredLegalVersion & { publishedBy: string }): Promise<StoredLegalVersion>
  activeMemberIds(): Promise<string[]>
  acceptTerms(userId: string, version: string, at: Date): Promise<void>
}

/** US-74.2: admin publishes a new Terms version with effectiveAt >= J+15; notifies members. */
export const publishLegalVersion =
  (deps: { uow: UnitOfWork<LegalVersionsRepository>; clock: Clock }) =>
  async (cmd: {
    actor: Actor
    version: string
    summaryEn: string
    summaryFr: string
    effectiveAt: string
  }): Promise<Result<StoredLegalVersion, LegalVersionError>> => {
    const admin = requireRole(cmd.actor, 'admin')
    if (!admin.ok) return admin
    const now = deps.clock.now()
    const effectiveAt = new Date(cmd.effectiveAt)
    if (Number.isNaN(effectiveAt.getTime()) || effectiveAt.getTime() < now.getTime() + MIN_TERMS_NOTICE_DAYS * DAY_MS) {
      return err({ kind: 'invalid', field: 'effectiveAt', reason: 'min_15_days_notice' })
    }

    return deps.uow.run(async (repo, publish) => {
      if (await repo.findByVersion(cmd.version)) {
        return err({ kind: 'conflict', reason: 'version_exists' })
      }
      const created = await repo.create({
        version: cmd.version,
        summaryEn: cmd.summaryEn,
        summaryFr: cmd.summaryFr,
        effectiveAt,
        publishedBy: cmd.actor.id,
      })
      for (const userId of await repo.activeMemberIds()) {
        publish({
          topic: 'notifications',
          payload: { type: 'moderation', userId, outcome: 'published' },
        })
      }
      return ok(created)
    })
  }

export const getLegalStatus =
  (deps: { repo: LegalVersionsRepository; clock: Clock }) =>
  async (): Promise<{
    currentVersion: string
    upcoming: { version: string; summaryEn: string; summaryFr: string; effectiveAt: string } | null
  }> => {
    const now = deps.clock.now().getTime()
    const all = await deps.repo.listAll()
    const active = all
      .filter((v) => v.effectiveAt.getTime() <= now)
      .sort((a, b) => b.effectiveAt.getTime() - a.effectiveAt.getTime())
    const upcomingRow = all
      .filter((v) => v.effectiveAt.getTime() > now)
      .sort((a, b) => a.effectiveAt.getTime() - b.effectiveAt.getTime())[0]
    return {
      currentVersion: active[0]?.version ?? TERMS_VERSION,
      upcoming: upcomingRow
        ? {
            version: upcomingRow.version,
            summaryEn: upcomingRow.summaryEn,
            summaryFr: upcomingRow.summaryFr,
            effectiveAt: upcomingRow.effectiveAt.toISOString(),
          }
        : null,
    }
  }

/** US-74.3: member accepts the current Terms version. */
export const acceptCurrentTerms =
  (deps: { repo: LegalVersionsRepository; clock: Clock }) =>
  async (cmd: { actor: Actor }): Promise<{ version: string }> => {
    const { currentVersion } = await getLegalStatus(deps)()
    await deps.repo.acceptTerms(cmd.actor.id, currentVersion, deps.clock.now())
    return { version: currentVersion }
  }
