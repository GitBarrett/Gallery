import { z } from 'zod'
import type { Db } from '../../../db/client'
import { onceOnly } from '../../../db/idempotency'
import type { MessageHandler } from '../../../platform/jobs'
import { eventEnvelope } from '../../../platform/unit-of-work'
import type { FeedbackGitHubClient, FeedbackImageReencoder, FeedbackObjectStorage } from '../application/ports'
import { processBugReport } from '../application/process-bug-report'
import { drizzleBugReportRepository } from '../infrastructure/drizzle-bug-report-repository'

const Payload = z.strictObject({
  bugReportId: z.uuid(),
})

/** Consumer of the `feedback` queue: processes bug reports idempotently through `processed_messages`. */
export const feedbackConsumer =
  (deps: {
    db: Db
    github: FeedbackGitHubClient
    storage?: Pick<FeedbackObjectStorage, 'get' | 'put' | 'delete'>
    reencoder?: FeedbackImageReencoder
  }): MessageHandler =>
  async (body) => {
    const { eventId, payload } = eventEnvelope.parse(body)
    const { bugReportId } = Payload.parse(payload)
    await onceOnly(deps.db, 'feedback.process', eventId, async (tx) => {
      await processBugReport({
        repo: drizzleBugReportRepository(tx),
        storage: deps.storage,
        reencoder: deps.reencoder,
        github: deps.github,
      })({ bugReportId })
    })
  }
