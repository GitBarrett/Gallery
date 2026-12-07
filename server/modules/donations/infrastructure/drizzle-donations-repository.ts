import { and, desc, eq } from 'drizzle-orm'
import type { Db, Transaction } from '../../../db/client'
import { donations, userBadges } from '../../../db/schema'
import { SUPPORTER_BADGE_KEY } from '../domain/donations'
import type { DonationsRepository, DonationStatus, StoredDonation } from '../application/ports'

const mapRow = (r: typeof donations.$inferSelect): StoredDonation => ({
  ...r,
  status: r.status as DonationStatus,
})

export const drizzleDonationsRepository = (db: Db | Transaction): DonationsRepository => ({
  async createPending(input) {
    const [created] = await db
      .insert(donations)
      .values({ ...input, status: 'pending' })
      .returning()
    return mapRow(created!)
  },

  async findByProviderRef(providerRef) {
    const [row] = await db.select().from(donations).where(eq(donations.providerRef, providerRef)).limit(1)
    return row ? mapRow(row) : null
  },

  async finalize(providerRef, status, donorEmail, at) {
    const [updated] = await db
      .update(donations)
      .set({
        status,
        confirmedAt: at,
        ...(donorEmail ? { donorEmail } : {}),
      })
      .where(and(eq(donations.providerRef, providerRef), eq(donations.status, 'pending')))
      .returning()
    return updated ? mapRow(updated) : null
  },

  async awardSupporterBadge(userId) {
    await db.insert(userBadges).values({ userId, badgeKey: SUPPORTER_BADGE_KEY, contestId: null }).onConflictDoNothing()
  },

  async listByUser(userId) {
    const rows = await db
      .select()
      .from(donations)
      .where(eq(donations.userId, userId))
      .orderBy(desc(donations.createdAt))
    return rows.map(mapRow)
  },
})
