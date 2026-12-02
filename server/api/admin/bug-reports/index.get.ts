import type { AdminBugReportsResponse } from '../../../../shared/contracts/feedback'
import { adminOrThrow, type BugReportRecord } from '../../../modules/feedback'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event): Promise<AdminBugReportsResponse> => {
  const { container, actor } = await requireContext(event)
  const items = adminOrThrow(await container.feedback.adminList({ actor })) as BugReportRecord[]
  return {
    items: items.map((r) => ({
      id: r.id,
      userId: r.userId,
      category: r.category,
      body: r.body,
      status: r.status,
      duplicateOf: r.duplicateOf,
      githubIssueNumber: r.githubIssueNumber,
      createdAt: r.createdAt.toISOString(),
    })),
  }
})
