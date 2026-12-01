import { describe, expect, it } from 'vitest'
import { fixedClock } from '../../../../tests/fakes/fixed-clock'
import { inMemoryBugReportRepository } from '../../../../tests/fakes/in-memory-bug-report-repository'
import { listAdminBugReports, markBugReportSpam } from './admin-bug-reports'

const clock = fixedClock('2026-12-01T12:00:00Z')
const admin = { id: 'admin-1', role: 'admin' as const, mfaVerified: true }
const mod = { id: 'mod-1', role: 'moderator' as const, mfaVerified: true }

describe('admin bug reports (T-54b)', () => {
  it('US-60.8 requires admin+MFA and marks a bug report as spam', async () => {
    const { repo, reports } = inMemoryBugReportRepository()
    await repo.create({
      id: 'rep-1',
      userId: 'u-1',
      ipHash: 'ip',
      category: 'other',
      body: 'Spam bug report content repeated',
      pageUrl: null,
      userAgent: null,
      screenshotKey: null,
      fingerprint: 'fp',
      duplicateOf: null,
      status: 'queued',
      createdAt: clock.now(),
    })

    const denied = await listAdminBugReports({ repo })({ actor: mod })
    expect(denied.ok).toBe(false)

    const listed = await listAdminBugReports({ repo })({ actor: admin })
    expect(listed.ok && listed.value).toHaveLength(1)

    const marked = await markBugReportSpam({ repo, clock })({ actor: admin, id: 'rep-1' })
    expect(marked.ok).toBe(true)
    expect(reports[0]?.status).toBe('spam')
  })
})
