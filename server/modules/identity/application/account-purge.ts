import type { Clock } from '../../../platform/clock'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import { DELETION_GRACE_MS } from './email-tokens'
import type { Fingerprint } from './ports'

/** Port: the accounts whose deletion is due, and their purge in one transaction (US-09.2). */
export interface AccountPurgeRepository {
  /** Accounts pending deletion since `before` at least, oldest first. */
  duePurges(before: Date, limit: number): Promise<string[]>
  /**
   * Deletes the account and all it owns if it is still pending deletion since `before`; `ref` replaces its id in the
   * audit log. False when there is nothing to purge (cancelled, or already purged).
   */
  purge(userId: string, before: Date, ref: string): Promise<boolean>
  isDue(userId: string, before: Date): Promise<boolean>
}

/** Port: the account's files in R2 (captures, avatar), removed before the rows that list them (media module). */
export interface AccountMedia {
  purge(userId: string): Promise<void>
}

// shortcut: 500 accounts a day, the rest the next day; enough until deletions reach hundreds a day
export const PURGES_PER_DAY = 500

/** Daily cron (03 § Crons): one `account-purge` message per account whose 30 days are over. Idempotent. */
export const queueAccountPurges =
  (deps: { uow: UnitOfWork<AccountPurgeRepository>; clock: Clock }) => async (): Promise<number> => {
    const before = new Date(deps.clock.now().getTime() - DELETION_GRACE_MS)
    return deps.uow.run(async (repo, publish) => {
      const due = await repo.duePurges(before, PURGES_PER_DAY)
      for (const userId of due) publish({ topic: 'account-purge', payload: { userId } })
      return due.length
    })
  }

/**
 * Purge of an account 30 days after its deletion request (US-09.2, Q109): its files first, then every row in one
 * transaction (cascade). The audit log keeps `deleted:<8 hex>` (HMAC of the id) instead of the account. The cancel link
 * expires with the 30 days, so a purge never races a cancellation. A replay finds nothing and does nothing.
 */
export const purgeAccount =
  (deps: { repo: AccountPurgeRepository; media: AccountMedia; fingerprint: Fingerprint; clock: Clock }) =>
  async (cmd: { userId: string }): Promise<'purged' | 'skipped'> => {
    const before = new Date(deps.clock.now().getTime() - DELETION_GRACE_MS)
    if (!(await deps.repo.isDue(cmd.userId, before))) return 'skipped'
    await deps.media.purge(cmd.userId)
    const ref = `deleted:${(await deps.fingerprint(`account:${cmd.userId}`)).slice(0, 8)}`
    return (await deps.repo.purge(cmd.userId, before, ref)) ? 'purged' : 'skipped'
  }
