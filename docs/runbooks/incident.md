# Runbook — Security or availability incident

08-securite.md § 12. Keep a dated note of every step (what, when, who): it is the post-mortem and, for a data
breach, the CNIL file.

## 1. Qualify (first 15 minutes)

| Question | Where to look |
|---|---|
| Is the site up? | `GET /api/health` (database, R2, queue); the external probe (alerts.md) |
| Errors since when? | Sentry (issues, release); `pnpm exec wrangler tail legendary-shots --format json` (live); Workers Logs (7 days) |
| Was a version just deployed? | GitHub Actions → `deploy-production`; Cloudflare → Workers → `legendary-shots` → Deployments |
| Personal data exposed? | which data, how many members, since when: decides § 5 |

Severity: **S1** data leak or account takeover, site down; **S2** a feature broken for everyone, moderation
overwhelmed; **S3** the rest.

## 2. Stop the damage

- **Bad deployment**: Cloudflare → Workers → `legendary-shots` → Deployments → *Rollback* to the previous version
  (the database migrations are backward compatible: expand → migrate → contract).
- **Maintenance mode** (every `/api` mutation answers 503, admins excepted, US-56.3): `/admin/settings` →
  `features.readonly` on. If the back office is unreachable, in the Neon SQL editor:
  `UPDATE site_settings SET value = 'true' WHERE key = 'features.readonly';` (applied within 60 s, settings cache).
  Turn it off the same way.
- **A compromised account**: ban it from the moderation queue (`/admin/moderation`, a report on its profile,
  US-53.3), or end its sessions in SQL:
  `UPDATE sessions SET revoked_at = now() WHERE user_id = '<id>' AND revoked_at IS NULL;`
- **Every session** (stolen session cookies, leaked `NUXT_APP_SECRET`): rotate `NUXT_APP_SECRET` (§ 3), which makes
  every cookie unreadable, and `UPDATE sessions SET revoked_at = now() WHERE revoked_at IS NULL;`
- **Spam or attack on a form**: Cloudflare → Security → WAF / rate limiting rules on the zone (once the domain is
  connected, Q24); Turnstile already guards sign-up, password reset and bug reports.

## 3. Rotate secrets

Generate each new value with `openssl rand -hex 32` piped into `wrangler secret put` (never displayed, never in a
file), e.g. `openssl rand -hex 32 | pnpm exec wrangler secret put NUXT_APP_SECRET --name legendary-shots`.

| Secret | Where to renew it | Effect of the rotation |
|---|---|---|
| `NUXT_APP_SECRET` | generate | every member signed out |
| `IP_HASH_KEY_CURRENT` | generate | ban fingerprints (`banned_identities`) stop matching: banned members could sign up again; purge pseudonyms change for later purges. Rotate only if leaked |
| `MFA_ENCRYPTION_KEY` | generate | stored TOTP secrets become unreadable: reset the MFA of every staff account (`/admin`, staff accounts), each sets it up again |
| `NUXT_OAUTH_GOOGLE_CLIENT_SECRET` | Google Cloud console → Credentials | none |
| `NUXT_OAUTH_BATTLEDOTNET_CLIENT_SECRET` | develop.battle.net → API Access | none |
| `TURNSTILE_SECRET_KEY` | Cloudflare → Turnstile → the widget → Rotate secret | none |
| `RESEND_API_KEY` | Resend → API keys (delete the old one) | none |
| `SIGHTENGINE_API_USER/SECRET` | Sightengine dashboard | none |
| `GITHUB_APP_PRIVATE_KEY` | GitHub App → Generate a private key, delete the old one; convert to PKCS#8 | none |
| `CF_API_TOKEN_PURGE` | Cloudflare → API tokens → Roll | none |
| Database password (`ls_app`) | Neon → Roles → Reset password; then `wrangler hyperdrive update 232936a763ef4fcf8d7b25b9bad0e3cb --connection-string …` | a few seconds of errors |
| GitHub secrets (`CLOUDFLARE_API_TOKEN`, `NEON_API_KEY`, `BACKUP_*`) | the provider, then GitHub → Settings → Secrets | none |

If production refuses `secret put` (it runs a rolled-back version): `wrangler versions secret bulk <file> --name
legendary-shots`, then deploy; delete the file once the upload is confirmed.

## 4. Repair

Fix through a pull request as usual (CI, preview). Data to restore: restore.md. Turn maintenance off, watch Sentry
and the probe for an hour.

## 5. Personal data breach

- **CNIL within 72 hours** of becoming aware of it, even with partial information:
  https://notifications.cnil.fr (nature, categories and number of people, likely consequences, measures taken).
- **Members concerned**, without undue delay when the risk is high (passwords, emails, private captures): an email
  saying what happened, what they should do (change password, watch for phishing), and who to contact.
- Record it in the breach log (registre des violations), even when no notification is needed.

## 6. After

Post-mortem within a week: timeline, cause, what worked, what to change (a test, an alert, a runbook line).
