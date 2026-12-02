import type { BugReportRepository, NewBugReport } from '../../server/modules/feedback'

/** In-memory BugReportRepository for feedback use case tests. */
export function inMemoryBugReportRepository() {
  const reports: NewBugReport[] = []
  const accountsCreated = new Map<string, Date>()
  const admins = new Set<string>()

  const repo: BugReportRepository = {
    async countSpamByUser(userId) {
      return reports.filter((r) => r.userId === userId && r.status === 'spam').length
    },
    async accountCreatedAt(userId) {
      return accountsCreated.get(userId) ?? null
    },
    async findRecentDuplicate(fingerprint, since) {
      const match = [...reports]
        .reverse()
        .find(
          (r) =>
            r.fingerprint === fingerprint &&
            r.createdAt >= since &&
            r.duplicateOf === null &&
            (r.status === 'queued' || r.status === 'sent' || r.status === 'held'),
        )
      return match ? { id: match.id } : null
    },
    async countRecentNonDuplicate(since) {
      return reports.filter(
        (r) => r.createdAt >= since && r.duplicateOf === null && (r.status === 'queued' || r.status === 'sent'),
      ).length
    },
    async hasHeldReportSince(since) {
      return reports.some((r) => r.createdAt >= since && r.status === 'held')
    },
    async findActiveAdminIds() {
      return [...admins]
    },
    async create(report: NewBugReport) {
      reports.push(report)
    },
  }

  return { repo, reports, accountsCreated, admins }
}
