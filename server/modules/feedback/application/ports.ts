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

/** Persistence port of the feedback module (10-clean-architecture.md). */
export interface BugReportRepository {
  countSpamByUser(userId: string): Promise<number>
  accountCreatedAt(userId: string): Promise<Date | null>
  findRecentDuplicate(fingerprint: string, since: Date): Promise<{ id: string } | null>
  countRecentNonDuplicate(since: Date): Promise<number>
  hasHeldReportSince(since: Date): Promise<boolean>
  findActiveAdminIds(): Promise<string[]>
  create(report: NewBugReport): Promise<void>
}

export interface FeedbackObjectStorage {
  put(key: string, body: Uint8Array, object: { bytes: number; contentType: string }): Promise<void>
  delete(key: string): Promise<void>
}

export type FeedbackHumanVerifier = (token: string, ip: string | undefined) => Promise<boolean>
