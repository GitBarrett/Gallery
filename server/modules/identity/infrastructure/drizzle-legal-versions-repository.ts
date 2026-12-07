import { eq } from 'drizzle-orm'
import type { Db, Transaction } from '../../../db/client'
import { legalVersions, users } from '../../../db/schema'
import type { LegalVersionsRepository } from '../application/legal-versions'

export const drizzleLegalVersionsRepository = (db: Db | Transaction): LegalVersionsRepository => ({
  async listAll() {
    return db
      .select({
        version: legalVersions.version,
        summaryEn: legalVersions.summaryEn,
        summaryFr: legalVersions.summaryFr,
        effectiveAt: legalVersions.effectiveAt,
      })
      .from(legalVersions)
  },

  async findByVersion(version) {
    const [row] = await db
      .select({
        version: legalVersions.version,
        summaryEn: legalVersions.summaryEn,
        summaryFr: legalVersions.summaryFr,
        effectiveAt: legalVersions.effectiveAt,
      })
      .from(legalVersions)
      .where(eq(legalVersions.version, version))
      .limit(1)
    return row ?? null
  },

  async create(input) {
    await db.insert(legalVersions).values(input)
    return input
  },

  async activeMemberIds() {
    const rows = await db.select({ id: users.id }).from(users).where(eq(users.status, 'active'))
    return rows.map((r) => r.id)
  },

  async acceptTerms(userId, version, at) {
    await db.update(users).set({ termsVersion: version, termsAcceptedAt: at }).where(eq(users.id, userId))
  },
})
