import type { BugReportRepository, NewBugReport } from '../../server/modules/feedback'

/** In-memory BugReportRepository for feedback use case tests (T-54a / T-54b). */
export function inMemoryBugReportRepository() {
  const reports: Array<NewBugReport & { githubIssueNumber?: number | null }> = []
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
      reports.push({ ...report, githubIssueNumber: null })
    },
    async findById(id) {
      const found = reports.find((r) => r.id === id)
      return found ? { ...found, githubIssueNumber: found.githubIssueNumber ?? null } : null
    },
    async markSent(id, githubIssueNumber, screenshotKey) {
      const target = reports.find((r) => r.id === id)
      if (!target) return
      target.status = target.duplicateOf ? 'duplicate' : 'sent'
      target.githubIssueNumber = githubIssueNumber
      if (screenshotKey !== undefined) target.screenshotKey = screenshotKey
    },
    async markSpam(id) {
      const target = reports.find((r) => r.id === id)
      if (!target) return false
      target.status = 'spam'
      return true
    },
    async listRecent(limit = 100) {
      return [...reports]
        .reverse()
        .slice(0, limit)
        .map((r) => ({ ...r, githubIssueNumber: r.githubIssueNumber ?? null }))
    },
  }

  return { repo, reports, accountsCreated, admins }
}
