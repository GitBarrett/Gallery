# Runbook — Backup and restore

Targets (03-architecture.md § Sauvegarde et reprise): **RPO** a few minutes for the database, 24 h for images;
**RTO** 4 h. This procedure is tested **once a quarter** (log at the end).

| What | Where | Kept |
|---|---|---|
| Database, point in time | Neon history of the `production` branch | 6 h on the free plan; **≥ 7 days required at public opening** (Launch plan, T-58) |
| Database, weekly logical dump | R2 bucket `legendary-shots-backups`, `neon/*.dump.age`, encrypted with age | 8 weeks (bucket lifecycle rule) |
| Deleted or hidden captures, purged accounts | R2 bucket `ls-prod`, prefix `trash/` | 30 days (lifecycle rule `trash-30d`) |
| Originals and variants | R2 bucket `ls-prod` (no object versioning) | while the capture exists |

## Setup (once, Adrien)

1. **Expire `trash/` after 30 days** (without it, deleted captures are never deleted):
   `pnpm exec wrangler r2 bucket lifecycle add ls-prod trash-30d trash/ --expire-days 30`
2. **Backups bucket**: `pnpm exec wrangler r2 bucket create legendary-shots-backups`, then
   `pnpm exec wrangler r2 bucket lifecycle add legendary-shots-backups keep-8-weeks neon/ --expire-days 56`.
3. **R2 token for the workflow**: Cloudflare dashboard → R2 → Manage API tokens → Create → *Object Read & Write*,
   **only** `legendary-shots-backups`. GitHub secrets `BACKUP_R2_ACCESS_KEY_ID` and `BACKUP_R2_SECRET_ACCESS_KEY`.
4. **Encryption key**: `age-keygen -o legendary-shots-backup.key` (age: https://github.com/FiloSottile/age).
   - The file holds the **private key**: store it in your password manager, then delete the file. Without it, no
     backup can be read; it never goes to GitHub or Cloudflare.
   - The `# public key: age1…` line goes to the GitHub secret `BACKUP_AGE_RECIPIENT`.
5. **Read-only database role** (Neon SQL editor, `production` branch, as `neondb_owner`):
   ```sql
   CREATE ROLE ls_backup LOGIN PASSWORD '<generated, 32+ characters>';
   GRANT pg_read_all_data TO ls_backup;
   ```
   GitHub secret `BACKUP_DATABASE_URL` = the **direct** connection string of `ls_backup` (Neon → Connect → uncheck
   *Connection pooling*), with `sslmode=require`.
6. Run the workflow once: GitHub → Actions → **backup** → *Run workflow*; the summary shows the object and its size.

## A. Data damaged or deleted less than the Neon history ago (fastest)

1. Turn maintenance on (incident.md § Maintenance) so nothing writes meanwhile.
2. Neon console → project → Branches → **Create branch** from `production`, *Past point in time*: just before the
   damage. Name it `restore-YYYYMMDD`.
3. Check the branch (SQL editor): the rows are there, `select count(*)` on the main tables looks right.
4. Either:
   - **whole database**: Neon → `production` → *Restore* → from `restore-YYYYMMDD` (Neon keeps a backup branch of the
     state it replaces); Hyperdrive keeps the same host, nothing else to change; or
   - **a few rows**: copy them from the branch to `production` with `INSERT … SELECT` through `dblink`, or by hand.
5. Turn maintenance off; delete the `restore-*` branch after a week.

## B. From a weekly dump (history too short, project lost)

1. Download: `aws s3 cp s3://legendary-shots-backups/neon/<file>.dump.age . --endpoint-url
   https://<account id>.r2.cloudflarestorage.com` (R2 token of step 3), or from the dashboard.
2. Decrypt: `age --decrypt -i legendary-shots-backup.key -o backup.dump <file>.dump.age`.
3. Target: a **new empty** Neon branch or project on PostgreSQL 18. Roles first, as its owner:
   ```sql
   CREATE ROLE app_rw NOLOGIN;
   CREATE ROLE ls_app LOGIN PASSWORD '<new>' IN ROLE app_rw;
   ```
4. Restore: `pg_restore --no-owner --no-privileges --dbname "<direct URL of the owner>" backup.dump`
   (`pg_restore` 18: `sudo apt install postgresql-client-18` or the PostgreSQL Windows installer).
5. Grants, as in migrations 0001 and 0030:
   ```sql
   GRANT USAGE ON SCHEMA public TO app_rw;
   GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_rw;
   GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_rw;
   ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_rw;
   REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM app_rw;
   REVOKE ALL ON FUNCTION pseudonymize_audit(uuid, text) FROM PUBLIC;
   GRANT EXECUTE ON FUNCTION pseudonymize_audit(uuid, text) TO app_rw;
   ```
6. Point production at it: `pnpm exec wrangler hyperdrive update 232936a763ef4fcf8d7b25b9bad0e3cb
   --connection-string "<pooled URL of ls_app>"`. Hyperdrive has no cache (ADR-016): effective at once.
7. Check `GET /api/health`, sign in, open a capture. Everything written after the dump is lost (RPO of this path:
   one week); tell the members if accounts or captures are missing.
8. Delete `backup.dump` and the decrypted copy from the computer.

## C. A capture deleted or hidden by mistake (less than 30 days ago)

Its files are in `trash/` of `ls-prod`: `trash/originals/<photoId>` and `trash/variants/<photoId>/*`.
- **Hidden** by a moderator: the moderation queue's *Undo* puts it back (images included, T-51a).
- **Deleted** by its author or a purge: the database row is gone too. Restore the row (A or B), then move the
  objects back: for each key, `pnpm exec wrangler r2 object get ls-prod/trash/<key> --file tmp --remote` and
  `pnpm exec wrangler r2 object put ls-prod/<key> --file tmp --remote`, then delete the `trash/` copies.

## Quarterly test log

The test restores the latest weekly dump into a throwaway Neon branch (B, steps 1 to 5, without step 6), checks the
row counts against production, and moves one test capture back from `trash/` (C). Write the result here.

| Date | Who | Dump restored | Time | Result |
|---|---|---|---|---|
| 2026-12-03 | Claude (T-56) | rehearsal on the local test database: B steps 1 to 5 with the same commands (pg_dump 18 → age → pg_restore 18, grants) | 1 s | 30 tables, identical row counts; `app_rw` cannot update `audit_log`, may run `pseudonymize_audit`. Production test: pending the setup above (Adrien) |
