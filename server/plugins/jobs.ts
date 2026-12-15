import { createDb, type Db } from '../db/client'
import { outboxRelay, queuesOf } from '../db/outbox'
import { purgeRateLimitCounters } from '../db/rate-limiter'
import { drizzleUnitOfWork } from '../db/unit-of-work'
import type { Bindings } from '../platform/bindings'
import { systemClock } from '../platform/clock'
import {
  dispatchBatch,
  dispatchCron,
  heartbeatCron,
  type CronHandler,
  type MessageHandler,
  type QueueMessage,
} from '../platform/jobs'
import {
  accountPurgeConsumer,
  drizzleAccountPurge,
  drizzleIdentityRepository,
  emailsConsumer,
  hmacFingerprint,
  queueAccountPurges,
  fakeMailer,
  mailboxMailer,
  purgeEndedInvites,
  purgeExpiredBans,
  purgeExpiredRedirects,
  purgeOldAudit,
  purgeWaitlist,
  liftEndedSuspensions,
  purgeExpiredTokens,
  resendMailer,
  type Mailer,
} from '../modules/identity'
import {
  cloudflareCachePurger,
  drizzleAccountCaptures,
  drizzleDownloadLog,
  drizzleMediaRepository,
  imagesBindingService,
  photoProcessConsumer,
  purgeDownloads,
  purgeAccountMedia,
  purgeOrphanUploads,
  r2ObjectStorage,
  type R2Bucket,
} from '../modules/media'
import {
  drizzleModerationDecisions,
  fakeModerationProvider,
  moderateCapture,
  purgeModerationHistory,
  sightengineProvider,
  type ModerationProvider,
} from '../modules/moderation'
import {
  drizzleContestScoringRepository,
  drizzleContestsRepository,
  recomputeContestScores,
  runContestLifecycle,
} from '../modules/contests'
import {
  drizzleGalleryRepository,
  drizzleLeaderboardRepository,
  objectSitemapStore,
  publishSitemap,
  recomputeLeaderboard,
} from '../modules/gallery'
import {
  drizzleDigestRepository,
  drizzleNotificationsRepository,
  notificationsConsumer,
  purgeNotifications,
  sendWeeklyDigests,
} from '../modules/notifications'
import {
  fakeGitHubClient,
  feedbackConsumer,
  githubAppClient,
  purgeOldBugReports,
  type FeedbackGitHubClient,
} from '../modules/feedback'
import { drizzleSettingsRepository, settingsReader, waitlistOpenedAt } from '../modules/settings'
import { EMAIL_FROM, FAKE_IP_HASH_KEY, loadConfig, requiredSecret as required } from '../platform/config'
import { uuidV7Generator } from '../platform/ids'
import { createLogger, type Logger } from '../platform/logger'

// Thresholds read at each capture (60 s cache): an admin change applies without redeploy (US-50.5). Missing
// Sightengine keys only send the captures to review (US-50.4, Q42).
// Kept per isolate, so the cache lasts across batches; safe: the repository opens and closes its connection per read
let settings: ReturnType<typeof settingsReader> | undefined
const cachedSettings = (env: Bindings) =>
  (settings ??= settingsReader({
    repository: drizzleSettingsRepository(env.HYPERDRIVE?.connectionString),
    clock: systemClock,
  }))

// Consumers per queue (name without preview suffix): each module adds its own with its task.
function mailerOf(logger: Logger, config: ReturnType<typeof loadConfig>, env: Bindings): Mailer {
  const fetcher = (url: string, init?: RequestInit) => fetch(url, init)
  return config.fakeProviders
    ? env.R2
      ? mailboxMailer({ bucket: env.R2, prefix: config.r2Prefix }) // previews: read by /__test/mailbox
      : fakeMailer(logger)
    : {
        send: (message) =>
          resendMailer({
            apiKey: required(config.resendApiKey, 'RESEND_API_KEY'),
            from: EMAIL_FROM,
            siteUrl: config.siteUrl,
            fetch: fetcher,
          }).send(message),
      }
}

function consumers(db: Db, logger: Logger, env: Bindings): Record<string, MessageHandler> {
  const config = loadConfig(process.env)
  const fetcher = (url: string, init?: RequestInit) => fetch(url, init)
  // Key checked at sending time: a missing one fails the email messages only (DLQ), not the other queues
  const mailer = mailerOf(logger, config, env)
  const ids = uuidV7Generator(systemClock)
  // Keys checked at sending time, as the mailer: missing ones fail the feedback messages only (retried, then DLQ)
  const githubApp = () =>
    githubAppClient({
      appId: required(config.githubAppId, 'GITHUB_APP_ID'),
      installationId: required(config.githubAppInstallationId, 'GITHUB_APP_INSTALLATION_ID'),
      privateKey: required(config.githubAppPrivateKey, 'GITHUB_APP_PRIVATE_KEY'),
      repo: required(config.githubFeedbackRepo, 'GITHUB_FEEDBACK_REPO'),
      fetch: fetcher,
    })
  const github: FeedbackGitHubClient = config.fakeProviders
    ? fakeGitHubClient(logger)
    : {
        createIssue: (input) => githubApp().createIssue(input),
        commentIssue: (issueNumber, body) => githubApp().commentIssue(issueNumber, body),
      }
  const feedbackStorage = env.R2
    ? r2ObjectStorage({ bucket: env.R2, prefix: config.r2Prefix, now: systemClock.now })
    : undefined
  const feedbackBucket = env.R2
  const feedbackImages = env.IMAGES ? imagesBindingService(env.IMAGES) : undefined
  const handlers: Record<string, MessageHandler> = {
    emails: emailsConsumer({ db, mailer, clock: systemClock, ids, siteUrl: config.siteUrl }),
    notifications: notificationsConsumer({ db, clock: systemClock }),
    feedback: feedbackConsumer({
      db,
      github,
      storage:
        feedbackStorage && feedbackBucket
          ? {
              get: async (key) => {
                const obj = await feedbackBucket.get(`${config.r2Prefix}${key}`)
                return obj ? new Uint8Array(await new Response(obj.body).arrayBuffer()) : null
              },
              put: (key, body, meta) => feedbackStorage.put(key, body, meta),
              delete: (key) => feedbackStorage.delete(key),
            }
          : undefined,
      reencoder: feedbackImages
        ? {
            reencodeToWebp: (bytes) =>
              feedbackImages.render(
                new ReadableStream({
                  start(c) {
                    c.enqueue(bytes)
                    c.close()
                  },
                }),
                { width: 1920, format: 'image/webp', quality: 85 },
              ),
          }
        : undefined,
    }),
  }
  const purger = cloudflareCachePurger({ token: config.cfApiTokenPurge, zoneId: config.cfZoneId, fetch: fetcher })
  // Without R2 (local runs), purges wait in the queue. Key checked at purge time, as the mailer's.
  if (env.R2) {
    const storage = r2ObjectStorage({ bucket: env.R2, prefix: config.r2Prefix, now: systemClock.now })
    const hashKey = () =>
      config.ipHashKey ?? (config.fakeProviders ? FAKE_IP_HASH_KEY : required(undefined, 'IP_HASH_KEY_CURRENT'))
    handlers['account-purge'] = accountPurgeConsumer({
      db,
      media: (tx) => ({
        purge: purgeAccountMedia({
          captures: drizzleAccountCaptures(tx),
          accounts: drizzleIdentityRepository(tx),
          storage,
          purger,
          siteUrl: config.siteUrl,
        }),
      }),
      fingerprint: (value) => hmacFingerprint(hashKey())(value),
      clock: systemClock,
    })
  }
  // Without R2 or Images (local runs), captures wait in the queue
  if (env.R2 && env.IMAGES) {
    const storage = r2ObjectStorage({ bucket: env.R2, prefix: config.r2Prefix, now: systemClock.now })
    const images = imagesBindingService(env.IMAGES)
    const moderate = autoModeration(db, logger, config, env)
    handlers['photo-process'] = photoProcessConsumer({
      repo: drizzleMediaRepository(db),
      uow: drizzleUnitOfWork(db, drizzleMediaRepository, relayOf(env, db), logger),
      storage,
      images,
      moderate,
      clock: systemClock,
      // US-07.6: the avatar versions live on the account (identity)
      avatars: {
        accounts: drizzleIdentityRepository(db),
        uow: drizzleUnitOfWork(db, drizzleIdentityRepository, relayOf(env, db), logger),
        storage,
        images,
        moderate,
        purger,
        siteUrl: config.siteUrl,
        logger,
      },
    })
  }
  return handlers
}

function autoModeration(db: Db, logger: Logger, config: ReturnType<typeof loadConfig>, env: Bindings) {
  const settings = cachedSettings(env)
  const provider: ModerationProvider = config.fakeProviders
    ? fakeModerationProvider()
    : {
        check: (image, context) =>
          sightengineProvider({
            apiUser: required(config.sightengineApiUser, 'SIGHTENGINE_API_USER'),
            apiSecret: required(config.sightengineApiSecret, 'SIGHTENGINE_API_SECRET'),
            fetch: (url, init) => fetch(url, init),
          }).check(image, context),
      }
  return moderateCapture({
    provider,
    decisions: drizzleModerationDecisions(db),
    thresholds: async () => (await settings(logger))['moderation.scores'],
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    logger,
  })
}

/** Runs a job with the database (Hyperdrive), then closes the connection: each cron opens its own. */
const withDb =
  (env: Bindings, run: (db: ReturnType<typeof createDb>) => Promise<unknown>): CronHandler =>
  async () => {
    if (!env.HYPERDRIVE) return
    const db = createDb(env.HYPERDRIVE.connectionString)
    try {
      return await run(db)
    } finally {
      await db.$client.end()
    }
  }
const relayOf = (env: Bindings, db: ReturnType<typeof createDb>) => outboxRelay(db, queuesOf(env), systemClock)

// Writes through the binding only, as the purge of the orphans
const sitemapOf = (db: Db, bucket: R2Bucket) => {
  const config = loadConfig(process.env)
  return publishSitemap({
    repo: drizzleGalleryRepository(db),
    store: objectSitemapStore(r2ObjectStorage({ bucket, prefix: config.r2Prefix, now: systemClock.now })),
    siteUrl: config.siteUrl,
  })()
}

// Deletes through the binding only: the S3 token, which signs uploads, is not needed
const purgeOrphans = (db: Db, bucket: R2Bucket) =>
  purgeOrphanUploads({
    repo: drizzleMediaRepository(db),
    storage: r2ObjectStorage({ bucket, prefix: loadConfig(process.env).r2Prefix, now: systemClock.now }),
    clock: systemClock,
  })()

const crons = (env: Bindings, logger: Logger): Record<string, CronHandler[]> => ({
  '*/5 * * * *': [
    withDb(env, (db) =>
      recomputeLeaderboard({
        repo: drizzleLeaderboardRepository(db),
        clock: systemClock,
        enabled: async () => (await cachedSettings(env)(logger))['features.leaderboard'],
      })(),
    ),
    withDb(env, (db) =>
      runContestLifecycle({
        uow: drizzleUnitOfWork(db, drizzleContestsRepository, relayOf(env, db), logger),
        clock: systemClock,
        enabled: async () => (await cachedSettings(env)(logger))['features.contests'],
      })(),
    ),
    withDb(env, (db) =>
      recomputeContestScores({
        repo: drizzleContestScoringRepository(db),
        clock: systemClock,
        enabled: async () => (await cachedSettings(env)(logger))['features.contests'],
      })(),
    ),
  ],
  '0 * * * *': [
    ...(env.NOTIFICATIONS_QUEUE ? [heartbeatCron(env.NOTIFICATIONS_QUEUE, systemClock)] : []),
    // Relay of the events a queue refused after the commit (T-05b)
    // shortcut: up to 1 h of delay and 100 events per run, switch to */5 with the contests cron (T-64a)
    withDb(env, (db) => relayOf(env, db).publish()),
    withDb(env, (db) => purgeRateLimitCounters(db, systemClock)), // ended windows (T-05c)
    withDb(env, (db) => purgeExpiredTokens(db, systemClock)),
    withDb(env, (db) => liftEndedSuspensions(db, systemClock)), // suspensions past their end (US-53.2)
    ...(env.R2 ? [withDb(env, (db) => purgeOrphans(db, env.R2!))] : []), // uploads never completed (US-10.7)
  ],
  '15 3 * * *': [
    withDb(env, (db) => relayOf(env, db).purge()),
    withDb(env, (db) => purgeExpiredRedirects(db, systemClock)), // former usernames (T-16b)
    withDb(env, (db) => purgeExpiredBans(db, systemClock)), // fingerprints of bans past their year (US-53.5)
    // Retention of privacy.md (T-57a): audit 2 years, moderation 1 year, bug reports 12 months, invitations
    withDb(env, (db) => purgeOldAudit(db)),
    withDb(env, (db) => purgeModerationHistory(db, systemClock)),
    withDb(env, (db) => purgeEndedInvites(db, systemClock)),
    withDb(env, async (db) => purgeWaitlist(db, systemClock, await waitlistOpenedAt(db))), // Q111
    ...(env.R2
      ? [
          withDb(env, (db) =>
            purgeOldBugReports(
              db,
              r2ObjectStorage({ bucket: env.R2!, prefix: loadConfig(process.env).r2Prefix, now: systemClock.now }),
              systemClock,
            ),
          ),
        ]
      : []),
    withDb(env, (db) => purgeNotifications({ repo: drizzleNotificationsRepository(db), clock: systemClock })()),
    withDb(env, (db) => purgeDownloads({ downloads: drizzleDownloadLog(db), clock: systemClock })()), // US-23.1
    withDb(env, (db) =>
      queueAccountPurges({
        uow: drizzleUnitOfWork(db, drizzleAccountPurge, relayOf(env, db), logger),
        clock: systemClock,
      })(),
    ), // accounts 30 days after their deletion request (US-09.2)
    ...(env.R2 ? [withDb(env, (db) => sitemapOf(db, env.R2!))] : []), // US-25.2
  ],
  // Monday 08:00 UTC: weekly unread notifications digest (US-36, T-62)
  '0 8 * * 1': [
    withDb(env, (db) => {
      const config = loadConfig(process.env)
      return sendWeeklyDigests({
        repo: drizzleDigestRepository(db),
        mailer: mailerOf(logger, config, env),
        clock: systemClock,
        secret:
          config.ipHashKey ?? (config.fakeProviders ? FAKE_IP_HASH_KEY : required(undefined, 'IP_HASH_KEY_CURRENT')),
        siteUrl: config.siteUrl,
        enabled: async () => (await cachedSettings(env)(logger))['features.weeklyDigest'],
      })()
    }),
  ],
})

// Nitro hooks validated by T-00f; acknowledgement happens message by message in dispatchBatch.
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('cloudflare:queue', async ({ batch, env }) => {
    const logger = createLogger({ correlationId: `queue:${batch.queue}`, module: 'jobs' })
    const messages = batch.messages as readonly QueueMessage[]
    const connection = (env as Bindings).HYPERDRIVE?.connectionString
    // Without database (local runs), only heartbeats are handled; other messages go back to the queue
    if (!connection) return dispatchBatch({ queue: batch.queue, messages }, {}, logger)
    const db = createDb(connection) // one connection per batch
    try {
      await dispatchBatch({ queue: batch.queue, messages }, consumers(db, logger, env as Bindings), logger)
    } finally {
      await db.$client.end()
    }
  })
  nitroApp.hooks.hook('cloudflare:scheduled', async ({ controller, env }) => {
    const logger = createLogger({ correlationId: `cron:${controller.scheduledTime}`, module: 'jobs' })
    await dispatchCron(controller.cron, crons(env as Bindings, logger), logger)
  })
})
