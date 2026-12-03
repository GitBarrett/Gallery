import { inArray } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { withRollback } from '../../../../tests/db'
import { bugReports } from '../../../db/schema'
import { purgeOldBugReports } from './drizzle-retention'

const NOW = new Date('2027-06-01T03:15:00Z')
const ago = (days: number) => new Date(NOW.getTime() - days * 24 * 3600_000)

describe('purgeOldBugReports', () => {
  it('deletes bug reports after 12 months, their screenshot first', async () => {
    await withRollback(async (tx) => {
      const report = (createdAt: Date, screenshotKey: string | null) => ({
        ipHash: 'h',
        category: 'other',
        body: 'Broken.',
        fingerprint: crypto.randomUUID(),
        screenshotKey,
        createdAt,
      })
      const [old, oldNoShot, recent] = await tx
        .insert(bugReports)
        .values([report(ago(400), 'feedback/old.webp'), report(ago(370), null), report(ago(300), 'feedback/new.webp')])
        .returning({ id: bugReports.id })
      const deleted: string[] = []

      await purgeOldBugReports(tx, { delete: async (key) => void deleted.push(key) }, { now: () => NOW })

      expect(deleted).toEqual(['feedback/old.webp'])
      const left = await tx
        .select({ id: bugReports.id })
        .from(bugReports)
        .where(inArray(bugReports.id, [old!.id, oldNoShot!.id, recent!.id]))
      expect(left).toEqual([{ id: recent!.id }])
    })
  })
})
