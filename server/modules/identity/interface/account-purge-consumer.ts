import { z } from 'zod'
import type { Db, Transaction } from '../../../db/client'
import { onceOnly } from '../../../db/idempotency'
import type { Clock } from '../../../platform/clock'
import type { MessageHandler } from '../../../platform/jobs'
import { eventEnvelope } from '../../../platform/unit-of-work'
import { purgeAccount, type AccountMedia } from '../application/account-purge'
import type { Fingerprint } from '../application/ports'
import { drizzleAccountPurge } from '../infrastructure/drizzle-account-purge'

const Payload = z.strictObject({ userId: z.uuid() })

/**
 * Consumer of the `account-purge` queue (US-09.2): one account per message, in one transaction. `media` reads the
 * account's files through that transaction (one connection per batch). A failure is retried, then goes to the DLQ.
 */
export const accountPurgeConsumer =
  (deps: {
    db: Db
    media: (tx: Transaction) => AccountMedia
    fingerprint: Fingerprint
    clock: Clock
  }): MessageHandler =>
  async (body) => {
    const { eventId, payload } = eventEnvelope.parse(body)
    const { userId } = Payload.parse(payload)
    await onceOnly(deps.db, 'account-purge', eventId, async (tx) => {
      await purgeAccount({
        repo: drizzleAccountPurge(tx),
        media: deps.media(tx),
        fingerprint: deps.fingerprint,
        clock: deps.clock,
      })({ userId })
    })
  }
