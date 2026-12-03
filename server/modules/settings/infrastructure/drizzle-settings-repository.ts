import { eq } from 'drizzle-orm'
import { createDb, type Db, type Transaction } from '../../../db/client'
import { siteSettings } from '../../../db/schema'
import type { SettingsRepository } from '../application/read-settings'

/**
 * Reads site_settings on its own connection, opened only when the cache expires (once a minute per isolate).
 * Without database (local development, Node tests), there is no row: the launch values apply.
 */
export const drizzleSettingsRepository = (connectionString: string | undefined): SettingsRepository => ({
  async all() {
    if (!connectionString) return []
    const db = createDb(connectionString)
    try {
      return await db.select({ key: siteSettings.key, value: siteSettings.value }).from(siteSettings)
    } finally {
      await db.$client.end()
    }
  },
})

/**
 * Maintenance flag (US-56.3) on the connection the request already holds: the guard of every mutation must not open
 * a second one (under load, the extra connections of the previews left requests waiting forever). Not in a
 * transaction: read before the route runs.
 */
export async function readOnlyFlag(db: Db | Transaction): Promise<boolean> {
  const [row] = await db
    .select({ value: siteSettings.value })
    .from(siteSettings)
    .where(eq(siteSettings.key, 'features.readonly'))
  return row?.value === true
}

/** Date of the first switch out of the invitation mode (Q111), null before the public opening. */
export async function waitlistOpenedAt(db: Db): Promise<Date | null> {
  const [row] = await db
    .select({ value: siteSettings.value })
    .from(siteSettings)
    .where(eq(siteSettings.key, 'waitlist.openedAt'))
  return typeof row?.value === 'string' ? new Date(row.value) : null
}
