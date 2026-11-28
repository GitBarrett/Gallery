import { eq } from 'drizzle-orm'
import { z } from '~~/shared/contracts/zod'
import { createDb } from '../../db/client'
import { users } from '../../db/schema'
import type { Bindings } from '../../platform/bindings'

const Body = z.strictObject({ email: z.email() })

// Previews and `nuxt dev` only (excluded from other builds, nuxt.config.ts): promotes an E2E test account to
// moderator so the staff MFA screens can be exercised end-to-end without direct database access.
export default defineEventHandler(async (event) => {
  const { email } = Body.parse(await readBody(event))
  const env = (event.context.cloudflare?.env ?? {}) as Bindings
  const db = createDb(env.HYPERDRIVE?.connectionString ?? process.env.DATABASE_URL!)
  await db.update(users).set({ role: 'moderator' }).where(eq(users.email, email.toLowerCase()))
  await db.$client.end()
  return { ok: true }
})
