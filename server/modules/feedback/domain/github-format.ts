import { formatBugReportReference, type BugReportCategory } from '../../../../shared/domain/feedback'

export interface GitHubIssueContent {
  title: string
  body: string
  labels: string[]
}

export interface FormatBugReportInput {
  id: string
  category: BugReportCategory
  body: string
  pageUrl: string | null
  userAgent: string | null
  userId: string | null
  screenshotKey: string | null
  createdAt: Date
}

const ZERO_WIDTH_SPACE = '\u200B'

/**
 * Neutralizes Markdown syntax, HTML tags, autolinks, and `@mentions` so untrusted bug report text
 * renders as plain text on GitHub and never pings users or teams (US-60.7).
 */
export function escapeGitHubMarkdown(raw: string): string {
  return raw
    .replaceAll('\r\n', '\n')
    .replaceAll('\r', '\n')
    .replace(/\\/g, '\\\\')
    .replace(/@([A-Za-z0-9_-])/g, `@${ZERO_WIDTH_SPACE}$1`)
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/([`*_~[\]()#!|])/g, '\\$1')
    .replace(/https?:\/\//gi, (m) => m.replace('://', `:${ZERO_WIDTH_SPACE}//`))
}

/** Formats a bug report into a GitHub issue with no personal data (never email, IP, or tokens; US-60.1, US-60.7). */
export function formatBugReportIssue(report: FormatBugReportInput): GitHubIssueContent {
  const ref = formatBugReportReference(report.id, report.createdAt)
  const firstLine = report.body.split('\n')[0]?.trim() ?? ''
  const summary = escapeGitHubMarkdown(firstLine.slice(0, 72))
  const title = `[${report.category}] ${summary || ref}`

  const lines = [
    `Reference: \`${ref}\``,
    `Category: \`${report.category}\``,
    `Submitted: \`${report.createdAt.toISOString()}\``,
    `Account ID: \`${report.userId ?? 'visitor'}\``,
    `Page URL: ${report.pageUrl ? escapeGitHubMarkdown(report.pageUrl) : 'none'}`,
    `User-Agent: ${report.userAgent ? escapeGitHubMarkdown(report.userAgent) : 'none'}`,
    `Screenshot: ${report.screenshotKey ? `stored (\`${report.screenshotKey}\`)` : 'none'}`,
    '',
    '### Description',
    '',
    escapeGitHubMarkdown(report.body),
  ]

  return {
    title,
    body: lines.join('\n'),
    labels: ['bug-report', 'needs-triage'],
  }
}

/** Formats a neutral "+1" comment when a duplicate bug report arrives within 7 days (US-60.5). */
export function formatDuplicateComment(reportId: string, createdAt: Date): string {
  const ref = formatBugReportReference(reportId, createdAt)
  return `+1 duplicate report (\`${ref}\`) received at \`${createdAt.toISOString()}\`.`
}
