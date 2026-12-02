import { asc, eq } from 'drizzle-orm'
import type { Db } from '../../../db/client'
import { auditLog, betaInvites, waitlistEntries } from '../../../db/schema'
import type { AdminInvitesRepository } from '../application/admin-invites'
import type { Locale } from '../application/ports'

export const drizzleAdminInvitesRepository = (db: Db): AdminInvitesRepository => ({
  async createInvite(invite) {
    await db.insert(betaInvites).values(invite)
  },
  async listWaitlist() {
    const rows = await db
      .select({
        id: waitlistEntries.id,
        email: waitlistEntries.email,
        locale: waitlistEntries.locale,
        createdAt: waitlistEntries.createdAt,
      })
      .from(waitlistEntries)
      .orderBy(asc(waitlistEntries.createdAt))
      .limit(200)
    return rows.map((r) => ({ ...r, locale: r.locale as Locale }))
  },
  async takeWaitlistEntry(id) {
    const [row] = await db.delete(waitlistEntries).where(eq(waitlistEntries.id, id)).returning({
      id: waitlistEntries.id,
      email: waitlistEntries.email,
      locale: waitlistEntries.locale,
      createdAt: waitlistEntries.createdAt,
    })
    return row ? { ...row, locale: row.locale as Locale } : null
  },
  async writeAudit(entry) {
    await db.insert(auditLog).values({ id: crypto.randomUUID(), ...entry })
  },
})
