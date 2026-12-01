import type { ReportTarget } from '../../shared/domain/reports'
import type { NewReport, ReportsRepository } from '../../server/modules/moderation'

export function inMemoryReportsRepository() {
  const targets: { targetType: ReportTarget; targetId: string; ownerId: string; status: string }[] = []
  const reporters = new Map<string, { emailVerifiedAt: Date | null; status: string }>()
  const reports: NewReport[] = []

  const repo: ReportsRepository = {
    async findTarget(targetType, targetId) {
      const t = targets.find((x) => x.targetType === targetType && x.targetId === targetId)
      return t ? { ownerId: t.ownerId } : null
    },
    async findReporter(userId) {
      return reporters.get(userId) ?? null
    },
    async createReport(report) {
      if (
        reports.some(
          (r) =>
            r.reporterId === report.reporterId && r.targetType === report.targetType && r.targetId === report.targetId,
        )
      )
        return false
      reports.push(report)
      return true
    },
    async countEligibleReports(targetType, targetId) {
      return reports.filter((r) => r.targetType === targetType && r.targetId === targetId && r.eligible).length
    },
    async hideTarget(targetType, targetId) {
      const t = targets.find((x) => x.targetType === targetType && x.targetId === targetId)
      if (t && (t.status === 'published' || t.status === 'visible')) t.status = 'hidden'
    },
  }
  return { repo, targets, reporters, reports }
}
