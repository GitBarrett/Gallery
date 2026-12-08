// moderation module (03-architecture.md § Modules): automatic moderation (T-24), reports (T-50), queue and decisions
// (T-51a); undo, sanctions and the screens arrive with their tasks.
export { decide, type ModerationOutcome, type ModerationThresholds } from './domain/decision'
export type {
  AutoDecision,
  ModerationDecisionsRepository,
  ModerationProvider,
  CaptureImages,
  ModerationQueueRepository,
  ModerationScores,
  QueueItem,
  QueueReport,
  NewReport,
  ReportsRepository,
} from './application/ports'
export { moderateCapture, PROVIDER_ATTEMPTS } from './application/moderate-capture'
export { reportContent, REPORTS_PER_DAY, type ModerationError } from './application/reports'
export {
  decideModeration,
  inspectCapture,
  listModerationQueue,
  QUEUE_SIZE,
  removeAbusiveLink,
  undoDecision,
} from './application/queue'
export { banAccount, liftBan, liftSuspension, sanctionAccount } from './application/sanctions'
export {
  listPendingAppeals,
  resolveAppeal,
  submitAppeal,
  type AppealError,
  type StoredAppeal,
} from './application/appeals'
export { drizzleAppealsRepository } from './infrastructure/drizzle-appeals-repository'
export { drizzleModerationDecisions } from './infrastructure/drizzle-moderation-decisions'
export { drizzleModerationQueue } from './infrastructure/drizzle-moderation-queue'
export { drizzleReportsRepository } from './infrastructure/drizzle-reports-repository'
export { purgeModerationHistory } from './infrastructure/drizzle-retention'
export { fakeModerationProvider } from './infrastructure/fake-moderation-provider'
export { sightengineProvider } from './infrastructure/sightengine-provider'
export { orThrow as moderationOrThrow } from './interface/moderation-http'
export { queueItemView } from './interface/queue-view'
