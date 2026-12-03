export type {
  BugReportRecord,
  BugReportRepository,
  BugReportStatus,
  FeedbackGitHubClient,
  FeedbackHumanVerifier,
  FeedbackImageReencoder,
  FeedbackObjectStorage,
  NewBugReport,
} from './application/ports'
export { listAdminBugReports, markBugReportSpam, type AdminBugReportsError } from './application/admin-bug-reports'
export { getBugReportStatus, type BugReportStatus as BugReportStatusView } from './application/get-status'
export { processBugReport } from './application/process-bug-report'
export {
  submitBugReport,
  type FeedbackError,
  type ScreenshotInput,
  type SubmitBugReportCommand,
  type SubmitBugReportResult,
} from './application/submit-bug-report'
export { escapeGitHubMarkdown, formatBugReportIssue, formatDuplicateComment } from './domain/github-format'
export {
  BUG_REPORT_BREAKER_PER_HOUR,
  BUG_REPORT_DUPLICATE_WINDOW_DAYS,
  BUG_REPORT_SPAM_THRESHOLD,
} from './domain/rules'
export { drizzleBugReportRepository } from './infrastructure/drizzle-bug-report-repository'
export { purgeOldBugReports } from './infrastructure/drizzle-retention'
export { fakeGitHubClient, githubAppClient } from './infrastructure/github-client'
export { feedbackConsumer } from './interface/feedback-consumer'
export {
  adminOrThrow,
  orThrow,
  parseBugReportJson,
  parseBugReportMultipart,
  type MultipartPart,
} from './interface/feedback-http'
