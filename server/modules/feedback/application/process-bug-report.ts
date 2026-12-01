import { formatBugReportIssue, formatDuplicateComment } from '../domain/github-format'
import type { BugReportRepository, FeedbackGitHubClient, FeedbackImageReencoder, FeedbackObjectStorage } from './ports'

export interface ProcessBugReportDeps {
  repo: Pick<BugReportRepository, 'findById' | 'markSent'>
  storage?: Pick<FeedbackObjectStorage, 'get' | 'put' | 'delete'>
  reencoder?: FeedbackImageReencoder
  github: FeedbackGitHubClient
}

async function reencodeScreenshotIfPresent(
  deps: ProcessBugReportDeps,
  reportId: string,
  screenshotKey: string | null,
): Promise<string | null> {
  if (!screenshotKey || !deps.storage?.get || !deps.reencoder) return screenshotKey
  const raw = await deps.storage.get(screenshotKey)
  if (!raw) return screenshotKey
  const clean = await deps.reencoder.reencodeToWebp(raw)
  const cleanKey = `feedback/${reportId}.webp`
  await deps.storage.put(cleanKey, clean, { bytes: clean.length, contentType: 'image/webp' })
  if (cleanKey !== screenshotKey) await deps.storage.delete(screenshotKey)
  return cleanKey
}

async function handleDuplicate(
  deps: ProcessBugReportDeps,
  report: { id: string; duplicateOf: string; createdAt: Date },
  screenshotKey: string | null,
): Promise<void> {
  const parent = await deps.repo.findById?.(report.duplicateOf)
  if (!parent) return
  if (!parent.githubIssueNumber) throw new Error(`Parent bug report ${parent.id} does not have a GitHub issue yet`)
  await deps.github.commentIssue(parent.githubIssueNumber, formatDuplicateComment(report.id, report.createdAt))
  await deps.repo.markSent?.(report.id, parent.githubIssueNumber, screenshotKey)
}

/** Processes a queued bug report: re-encodes screenshot and creates/comments on GitHub issue (US-60.1, US-60.5). */
export const processBugReport =
  (deps: ProcessBugReportDeps) =>
  async (cmd: { bugReportId: string }): Promise<void> => {
    const report = await deps.repo.findById?.(cmd.bugReportId)
    if (!report || report.status === 'spam' || report.status === 'held') return

    const screenshotKey = await reencodeScreenshotIfPresent(deps, report.id, report.screenshotKey)
    if (report.duplicateOf) {
      await handleDuplicate(
        deps,
        { id: report.id, duplicateOf: report.duplicateOf, createdAt: report.createdAt },
        screenshotKey,
      )
      return
    }
    if (report.githubIssueNumber) return
    const { issueNumber } = await deps.github.createIssue(formatBugReportIssue({ ...report, screenshotKey }))
    await deps.repo.markSent?.(report.id, issueNumber, screenshotKey)
  }
