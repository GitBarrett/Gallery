import type { BugReportCategory } from '../../../../shared/domain/feedback'

export type BugReportStatus = 'queued' | 'sent' | 'duplicate' | 'spam' | 'held'

export interface NewBugReport {
  id: string
  userId: string | null
  ipHash: string
  category: BugReportCategory
  body: string
  pageUrl: string | null
  userAgent: string | null
  screenshotKey: string | null
  fingerprint: string
  duplicateOf: string | null
  status: BugReportStatus
  createdAt: Date
}

export interface BugReportRecord extends NewBugReport {
  githubIssueNumber: number | null
}

/** Persistence port of the feedback module (10-clean-architecture.md). */
export interface BugReportRepository {
  countSpamByUser(userId: string): Promise<number>
  accountCreatedAt(userId: string): Promise<Date | null>
  findRecentDuplicate(fingerprint: string, since: Date): Promise<{ id: string } | null>
  countRecentNonDuplicate(since: Date): Promise<number>
  hasHeldReportSince(since: Date): Promise<boolean>
  findActiveAdminIds(): Promise<string[]>
  create(report: NewBugReport): Promise<void>
  findById?(id: string): Promise<BugReportRecord | null>
  markSent?(id: string, githubIssueNumber: number, screenshotKey?: string | null): Promise<void>
  markSpam?(id: string, actorId: string, now: Date): Promise<boolean>
  listRecent?(limit?: number): Promise<BugReportRecord[]>
}

export interface FeedbackObjectStorage {
  get?(key: string): Promise<Uint8Array | null>
  put(key: string, body: Uint8Array, object: { bytes: number; contentType: string }): Promise<void>
  delete(key: string): Promise<void>
}

export interface FeedbackImageReencoder {
  reencodeToWebp(bytes: Uint8Array): Promise<Uint8Array>
}

export interface FeedbackGitHubClient {
  createIssue(input: { title: string; body: string; labels: string[] }): Promise<{ issueNumber: number }>
  commentIssue(issueNumber: number, body: string): Promise<void>
}

export type FeedbackHumanVerifier = (token: string, ip: string | undefined) => Promise<boolean>
