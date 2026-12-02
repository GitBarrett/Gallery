import { describe, expect, it } from 'vitest'
import { inMemoryBugReportRepository } from '../../../../tests/fakes/in-memory-bug-report-repository'
import type { FeedbackGitHubClient } from './ports'
import { processBugReport } from './process-bug-report'

function makeFakeGitHub() {
  const issues: Array<{ number: number; title: string; body: string; labels: string[] }> = []
  const comments: Array<{ issueNumber: number; body: string }> = []
  const client: FeedbackGitHubClient = {
    async createIssue(input) {
      const number = issues.length + 1
      issues.push({ number, ...input })
      return { issueNumber: number }
    },
    async commentIssue(issueNumber, body) {
      comments.push({ issueNumber, body })
    },
  }
  return { client, issues, comments }
}

describe('processBugReport (T-54b)', () => {
  it('US-60.1 re-encodes screenshot, creates escaped GitHub issue, and marks sent', async () => {
    const { repo, reports } = inMemoryBugReportRepository()
    const github = makeFakeGitHub()
    const stored = new Map<string, Uint8Array>([['feedback/r1.png', new Uint8Array([1, 2, 3])]])

    await repo.create({
      id: '019a0000-0000-7000-8000-000000000001',
      userId: null,
      ipHash: 'ip',
      category: 'cant_sign_in',
      body: 'Cannot sign in @everyone',
      pageUrl: 'https://legendary.shots/signin',
      userAgent: 'TestBrowser',
      screenshotKey: 'feedback/r1.png',
      fingerprint: 'fp1',
      duplicateOf: null,
      status: 'queued',
      createdAt: new Date('2026-12-01T10:00:00Z'),
    })

    await processBugReport({
      repo,
      storage: {
        async get(key) {
          return stored.get(key) ?? null
        },
        async put(key, body) {
          stored.set(key, body)
        },
        async delete(key) {
          stored.delete(key)
        },
      },
      reencoder: {
        async reencodeToWebp() {
          return new Uint8Array([9, 9, 9])
        },
      },
      github: github.client,
    })({ bugReportId: '019a0000-0000-7000-8000-000000000001' })

    expect(github.issues).toHaveLength(1)
    expect(github.issues[0]?.body).not.toMatch(/@[A-Za-z0-9]/)
    expect(stored.has('feedback/r1.png')).toBe(false)
    expect(stored.get('feedback/019a0000-0000-7000-8000-000000000001.webp')).toEqual(new Uint8Array([9, 9, 9]))
    expect(reports[0]?.status).toBe('sent')
  })

  it('US-60.5 posts +1 comment on parent GitHub issue for duplicate reports', async () => {
    const { repo } = inMemoryBugReportRepository()
    const github = makeFakeGitHub()

    await repo.create({
      id: '019a0000-0000-7000-8000-000000000001',
      userId: null,
      ipHash: 'ip',
      category: 'cant_sign_in',
      body: 'Original issue description here',
      pageUrl: null,
      userAgent: null,
      screenshotKey: null,
      fingerprint: 'fp1',
      duplicateOf: null,
      status: 'queued',
      createdAt: new Date('2026-12-01T10:00:00Z'),
    })
    await processBugReport({ repo, github: github.client })({
      bugReportId: '019a0000-0000-7000-8000-000000000001',
    })

    await repo.create({
      id: '019a0000-0000-7000-8000-000000000002',
      userId: null,
      ipHash: 'ip',
      category: 'cant_sign_in',
      body: 'Original issue description here',
      pageUrl: null,
      userAgent: null,
      screenshotKey: null,
      fingerprint: 'fp1',
      duplicateOf: '019a0000-0000-7000-8000-000000000001',
      status: 'duplicate',
      createdAt: new Date('2026-12-01T10:05:00Z'),
    })
    await processBugReport({ repo, github: github.client })({
      bugReportId: '019a0000-0000-7000-8000-000000000002',
    })

    expect(github.issues).toHaveLength(1)
    expect(github.comments).toHaveLength(1)
    expect(github.comments[0]).toMatchObject({ issueNumber: 1 })
    expect(github.comments[0]?.body).toContain('+1')
  })
})
