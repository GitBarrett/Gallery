// Staff commands with direct database access (US-55.4, US-55.5; 08-securite.md § 3), DATABASE_URL from .env or env:
//   pnpm admin:promote --email <email> [--force]   first admin; --force (typed confirmation) when one already exists
//   pnpm admin:reset-mfa --email <email>           lost TOTP and recovery codes: reset, sessions revoked
// Both write the audit_log (no actor: run from the database).
import { createInterface } from 'node:readline/promises'
import postgres from 'postgres'

const audit = (sql, action, userId, before, after) => sql`
  insert into audit_log (actor_id, action, target_type, target_id, before, after)
  values (null, ${action}, 'user', ${userId}, ${JSON.stringify(before)}::jsonb, ${JSON.stringify(after)}::jsonb)`

async function findUser(sql, email) {
  const [user] = await sql`select id, role from users where lower(email) = lower(${email})`
  if (!user) throw new Error(`Account not found: ${email}`)
  return user
}

/** Makes the account admin (US-55.4); refused when an admin already exists, unless `force`. */
export async function promoteAdmin(sql, { email, force = false }) {
  const user = await findUser(sql, email)
  const [{ count }] = await sql`select count(*)::int as count from users where role = 'admin'`
  if (count > 0 && !force) throw new Error('An admin already exists; pass --force to promote another one')
  await sql.begin(async (tx) => {
    await tx`update users set role = 'admin' where id = ${user.id}`
    await audit(tx, 'admin.promote', user.id, { role: user.role }, { role: 'admin' })
  })
  console.log(`${email} is now admin (was ${user.role}).`)
}

/** Clears the TOTP and the recovery codes and revokes every session (US-55.5): set up again at the next sign-in. */
export async function resetStaffMfa(sql, { email }) {
  const user = await findUser(sql, email)
  await sql.begin(async (tx) => {
    await tx`update users set mfa_totp_secret_enc = null, mfa_enabled_at = null, mfa_last_step = null where id = ${user.id}`
    await tx`delete from mfa_recovery_codes where user_id = ${user.id}`
    await tx`update sessions set revoked_at = now() where user_id = ${user.id} and revoked_at is null`
    await audit(tx, 'admin.reset_mfa', user.id, { mfa: 'enabled' }, { mfa: 'reset' })
  })
  console.log(`TOTP reset and sessions revoked for ${email}.`)
}

export function parseArgs([command, ...rest]) {
  const at = rest.indexOf('--email')
  const email = at >= 0 ? rest[at + 1] : undefined
  if (!['promote', 'reset-mfa'].includes(command)) throw new Error(`Unknown command: ${command}`)
  if (!email || email.startsWith('--')) throw new Error('Missing --email <email>')
  return { command, email, force: rest.includes('--force') }
}

/** `--force` goes on only once the email is typed again (US-55.4: « sauf --force confirmé »). */
async function confirmed(email) {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return (await rl.question(`An admin already exists. Type ${email} to promote it anyway: `)).trim() === email
  } finally {
    rl.close()
  }
}

if (process.argv[1]?.endsWith('admin.mjs')) {
  try {
    process.loadEnvFile('.env')
  } catch {
    // no .env: the environment holds DATABASE_URL
  }
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set')
  const { command, email, force } = parseArgs(process.argv.slice(2))
  if (force && !(await confirmed(email))) throw new Error('Not confirmed')
  const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} })
  try {
    if (command === 'promote') await promoteAdmin(sql, { email, force })
    else await resetStaffMfa(sql, { email })
  } finally {
    await sql.end()
  }
}
