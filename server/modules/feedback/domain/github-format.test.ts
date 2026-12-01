import { describe, expect, it } from 'vitest'
import { escapeGitHubMarkdown, formatBugReportIssue, formatDuplicateComment } from './github-format'

describe('GitHub bug report escaping (US-60.7)', () => {
  it('neutralizes @mentions, Markdown syntax, HTML tags, and autolinks', () => {
    const escaped = escapeGitHubMarkdown(
      'Hello @someone and @my-org/team! **bold** [link](https://evil.example) <script>alert(1)</script> #123',
    )
    expect(escaped).not.toMatch(/@[A-Za-z0-9]/)
    expect(escaped).toContain('@\u200Bsomeone')
    expect(escaped).toContain('@\u200Bmy-org/team')
    expect(escaped).toContain('\\*\\*bold\\*\\*')
    expect(escaped).toContain('\\[link\\]\\(https:\u200B//evil.example\\)')
    expect(escaped).toContain('&lt;script&gt;alert\\(1\\)&lt;/script&gt;')
    expect(escaped).toContain('\\#123')
  })

  it('formats issue with labels and without personal data', () => {
    const issue = formatBugReportIssue({
      id: '019a0000-0000-7000-8000-000000000042',
      category: 'display',
      body: 'Broken layout @admin\nDetails with `code`',
      pageUrl: 'https://legendary.shots/gallery',
      userAgent: 'Mozilla/5.0',
      userId: '019a0000-0000-7000-8000-000000000099',
      screenshotKey: 'feedback/019a0000-0000-7000-8000-000000000042.webp',
      createdAt: new Date('2026-12-01T12:00:00Z'),
    })
    expect(issue.labels).toEqual(['bug-report', 'needs-triage'])
    expect(issue.title).toContain('[display]')
    expect(issue.title).not.toMatch(/@[A-Za-z0-9]/)
    expect(issue.body).toContain('BR-2612-0042')
    expect(issue.body).not.toMatch(/@[A-Za-z0-9]/)
  })

  it('formats +1 duplicate comment cleanly', () => {
    const comment = formatDuplicateComment('019a0000-0000-7000-8000-000000000042', new Date('2026-12-01T12:05:00Z'))
    expect(comment).toContain('+1')
    expect(comment).toContain('BR-2612-0042')
  })
})
