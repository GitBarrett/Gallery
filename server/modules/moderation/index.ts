// moderation module (03-architecture.md § Modules): automatic moderation (T-24), reports (T-50); the queue, decisions
// and sanctions arrive with their tasks.
export { decide, type ModerationOutcome, type ModerationThresholds } from './domain/decision'
export type {
  AutoDecision,
  ModerationDecisionsRepository,
  ModerationProvider,
  ModerationScores,
  NewReport,
  ReportsRepository,
} from './application/ports'
export { moderateCapture, PROVIDER_ATTEMPTS } from './application/moderate-capture'
export { reportContent, REPORTS_PER_DAY, type ModerationError } from './application/reports'
export { drizzleModerationDecisions } from './infrastructure/drizzle-moderation-decisions'
export { drizzleReportsRepository } from './infrastructure/drizzle-reports-repository'
export { fakeModerationProvider } from './infrastructure/fake-moderation-provider'
export { sightengineProvider } from './infrastructure/sightengine-provider'
export { orThrow as moderationOrThrow } from './interface/moderation-http'
