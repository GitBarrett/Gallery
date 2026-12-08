import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { emptyData, migrate, setAppRole } from '../../scripts/database.mjs'

// Blank database created for this file (11-strategie-de-tests.md § 7): migrations apply from scratch.
const base = process.env.DATABASE_URL
if (!base) throw new Error('DATABASE_URL missing: Postgres service in CI, .env.test locally')
const name = `migrations_${Date.now()}`
const url = Object.assign(new URL(base), { pathname: `/${name}` })
const admin = postgres(base, { max: 1, onnotice: () => {} })
const sql = postgres(String(url), { max: 1, onnotice: () => {} })

beforeAll(async () => {
  await admin.unsafe(`create database ${name}`)
  await migrate(url)
}, 60_000)

afterAll(async () => {
  await sql.end()
  await admin.unsafe(`drop database ${name} with (force)`)
  await admin.end()
})

describe('migrations (T-05a)', () => {
  it('create every cross-cutting table on a blank database', async () => {
    const tables = ['outbox', 'processed_messages', 'site_settings', 'audit_log', 'rate_limit_counters', 'donations']
    tables.push('users', 'sessions', 'email_tokens') // T-11a
    tables.push('beta_invites', 'waitlist_entries') // T-11d
    tables.push('oauth_accounts') // T-14
    tables.push('username_redirects') // T-16b
    tables.push('user_social_links') // T-16c
    tables.push('game_versions', 'tags') // T-20a
    tables.push('zones') // T-20b
    tables.push('mfa_recovery_codes') // T-18b
    tables.push('photos') // T-21
    tables.push('notifications') // T-23a
    tables.push('moderation_decisions') // T-24
    tables.push('photo_metadata', 'photo_tags') // T-26d
    tables.push('downloads') // T-34a
    tables.push('likes') // T-40a
    tables.push('comments') // T-41a
    tables.push('comment_likes') // T-57x
    tables.push('reports') // T-50
    tables.push('sanctions') // T-52a
    tables.push('banned_identities') // T-52b
    tables.push('bug_reports') // T-54a
    tables.push(
      'appeals', // T-71
      'collections',
      'collection_photos', // v1.x, follows and collections
      'contests',
      'contest_entries',
      'contest_like_signals',
      'leaderboard_snapshots', // v1.x, contests
      'data_exports',
      'legal_versions',
      'follows',
      'user_badges', // v1.x
      'secret_quests',
      'secret_steps',
      'secret_progress', // v1.x, T-74
    )
    const found = await sql`select tablename from pg_tables where schemaname = 'public'`
    expect(found.map((t) => t.tablename).sort()).toEqual(tables.sort())
  })

  it('can run again without applying anything', async () => {
    await expect(migrate(url)).resolves.toBeUndefined()
  })

  it('generate UUID v7 keys by default', async () => {
    const [row] = await sql`insert into outbox (topic, payload) values ('t', '{}') returning id`
    expect(row!.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it('give the application role no UPDATE, DELETE or TRUNCATE on audit_log', async () => {
    const can = async (table: string, privilege: string) =>
      (await sql`select has_table_privilege('app_rw', ${table}, ${privilege}) as ok`)[0]!.ok
    expect(await can('audit_log', 'INSERT')).toBe(true)
    expect(await can('audit_log', 'SELECT')).toBe(true)
    expect(await can('audit_log', 'UPDATE')).toBe(false)
    expect(await can('audit_log', 'DELETE')).toBe(false)
    expect(await can('audit_log', 'TRUNCATE')).toBe(false)
    expect(await can('outbox', 'UPDATE')).toBe(true)
  })

  it('let the application role delete audit_log entries only through purge_audit_log (2 years)', async () => {
    const [row] = await sql`select has_function_privilege('app_rw', 'purge_audit_log()', 'EXECUTE') as app,
        (select prosecdef from pg_proc where proname = 'purge_audit_log') as definer,
        exists (select from pg_proc, aclexplode(proacl) where proname = 'purge_audit_log' and grantee = 0) as public`
    expect(row).toEqual({ app: true, definer: true, public: false })
  })

  it('US-09.2 let the application role rewrite audit_log only through pseudonymize_audit', async () => {
    const [row] = await sql`select has_function_privilege('app_rw', 'pseudonymize_audit(uuid, text)', 'EXECUTE') as app,
        (select prosecdef from pg_proc where proname = 'pseudonymize_audit') as definer,
        exists (select from pg_proc, aclexplode(proacl) where proname = 'pseudonymize_audit' and grantee = 0) as public`
    expect(row).toEqual({ app: true, definer: true, public: false })
  })

  it('seed the base settings: donations stay disabled', async () => {
    const [setting] = await sql`select value from site_settings where key = 'features.donations'`
    expect(setting!.value).toBe(false)
  })

  it('empty every table of the preview template except the site settings, without their author', async () => {
    const author = (
      await sql`insert into users (email, username) values ('admin@example.com', 'Admin') returning id`
    )[0]!.id
    await sql`insert into sessions (id_hash, user_id, expires_at) values ('h', ${author}, now())`
    await sql`insert into outbox (topic, payload) values ('emails', '{"to":"someone@example.com"}')`
    await sql`insert into audit_log (actor_id, action, target_type, target_id) values (${author}, 'ban', 'user', '1')`
    await sql`update site_settings set updated_by = ${author}`
    await emptyData(url)
    for (const table of [
      'outbox',
      'processed_messages',
      'audit_log',
      'rate_limit_counters',
      'donations',
      'users',
      'sessions',
    ])
      expect((await sql.unsafe(`select count(*)::int as n from ${table}`))[0]!.n).toBe(0)
    expect(await sql`select key, updated_by from site_settings`).toEqual([
      { key: 'features.donations', updated_by: null },
    ])
  })

  it('make email and username unique ignoring case, keeping the display case (T-11a)', async () => {
    await sql`insert into users (email, username) values ('Ash@Example.com', 'Ash_Barrett')`
    await expect(sql`insert into users (email, username) values ('ash@example.com', 'other')`).rejects.toThrow(
      /users_email_unique/,
    )
    await expect(sql`insert into users (email, username) values ('other@example.com', 'ash_barrett')`).rejects.toThrow(
      /users_username_unique/,
    )
    expect((await sql`select username from users where lower(username) = 'ash_barrett'`)[0]!.username).toBe(
      'Ash_Barrett',
    )
  })

  it('connect the Worker with a plain login role that can insert into audit_log but never update or delete it', async () => {
    const appUrl = await setAppRole(url)
    expect(appUrl.username).toBe('ls_app')
    const app = postgres(String(appUrl), { max: 1, onnotice: () => {} })
    try {
      const [role] = await app`select rolsuper, rolcreaterole, rolcreatedb from pg_roles where rolname = current_user`
      expect(role).toEqual({ rolsuper: false, rolcreaterole: false, rolcreatedb: false })
      await app`insert into audit_log (action, target_type, target_id) values ('test', 'photo', '1')`
      await expect(app`update audit_log set action = 'forged'`).rejects.toThrow(/permission denied/)
      await expect(app`delete from audit_log`).rejects.toThrow(/permission denied/)
      await expect(app`truncate audit_log`).rejects.toThrow(/permission denied/)
      await app`update outbox set topic = topic` // the other tables stay writable
      // Deleting an account detaches its audit entries, although the role cannot update audit_log (T-11a)
      const id = (await app`insert into users (username) values ('Leaving') returning id`)[0]!.id
      await app`insert into audit_log (actor_id, action, target_type, target_id) values (${id}, 'test', 'user', '1')`
      await app`delete from users where id = ${id}`
      expect((await app`select count(*)::int as n from audit_log where actor_id = ${id}`)[0]!.n).toBe(0)
    } finally {
      await app.end()
    }
  })
})
