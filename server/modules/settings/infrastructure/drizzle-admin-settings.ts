import { eq } from 'drizzle-orm'
import type { Db } from '../../../db/client'
import { auditLog, siteSettings } from '../../../db/schema'
import type { AdminSettingsRepository } from '../application/admin-settings'

export const drizzleAdminSettingsRepository = (db: Db): AdminSettingsRepository => ({
  async getValue(key) {
    const [row] = await db.select({ value: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, key))
    return row?.value ?? null
  },
  async upsertSetting({ key, value, before, actorId, action, now }) {
    await db
      .insert(siteSettings)
      .values({ key, value, updatedBy: actorId, updatedAt: now })
      .onConflictDoUpdate({
        target: siteSettings.key,
        set: { value, updatedBy: actorId, updatedAt: now },
      })
    await db.insert(auditLog).values({
      id: crypto.randomUUID(),
      actorId,
      action,
      targetType: 'setting',
      targetId: key,
      before,
      after: value,
    })
  },
  async insertIfAbsent(key, value, now) {
    await db.insert(siteSettings).values({ key, value, updatedAt: now }).onConflictDoNothing()
  },
})
