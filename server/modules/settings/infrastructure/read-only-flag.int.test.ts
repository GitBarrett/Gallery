import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { withRollback } from '../../../../tests/db'
import { siteSettings } from '../../../db/schema'
import { readOnlyFlag } from './drizzle-settings-repository'

describe('readOnlyFlag', () => {
  it('US-56.3 reads features.readonly on the given connection: off without a row, on once set', async () => {
    await withRollback(async (tx) => {
      await tx.delete(siteSettings).where(eq(siteSettings.key, 'features.readonly'))
      expect(await readOnlyFlag(tx)).toBe(false)
      await tx.insert(siteSettings).values({ key: 'features.readonly', value: true })
      expect(await readOnlyFlag(tx)).toBe(true)
    })
  })
})
