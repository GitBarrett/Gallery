# Runbook — Alerts

03-architecture.md § Observabilité: the admin is told by email of each condition below. What sends it, and what to do.

| Condition | Sent by | Status |
|---|---|---|
| Site down (`GET /api/health` not 200) | UptimeRobot, every 5 min | **setup below (Adrien)** |
| 5xx above 2 % over 5 min | Sentry metric alert on the failure rate | **setup below (Adrien)** |
| `photo-process` above 500 messages, or a dead-letter queue not empty | GitHub workflow `alerts` (hourly, `scripts/queue-alerts.mjs`): a failed run, emailed by GitHub | active once merged |
| Bug reports circuit breaker tripped (30 per hour) | the site itself: email `feedback_breaker` to admins (T-54a) | active |
| A provider at 80 % of its monthly budget | each provider's own budget alert | **setup below (Adrien)** |
| Weekly backup failed | GitHub workflow `backup`: a failed run, emailed by GitHub | active once restore.md § Setup is done |

GitHub emails failed scheduled runs to the account that last changed their schedule: check GitHub → Settings →
Notifications → Actions → *Only notify for failed workflows* is on, with email.

## Setup (once, Adrien)

1. **Uptime**: https://uptimerobot.com (free) → New monitor → HTTP(s), URL
   `https://legendary-shots.aleygues.workers.dev/api/health` (the domain once connected), interval 5 min, alert
   contact: your email. (Cloudflare Health Checks need a zone on a paid plan: UptimeRobot until then.)
2. **5xx rate**: Sentry → Alerts → Create alert → *Performance* → *Failure rate*, project of the site,
   `failure_rate() > 0.02` over 5 minutes, environment `production`, action: email to you. Sentry samples 10 % of the
   requests: a rate on few requests is noisy, raise the threshold to 5 % if it alerts for nothing.
3. **Budgets** (80 % of the monthly amount of 05-finops.md):
   - Cloudflare → Manage account → Billing → *Billing notifications* (usage-based billing alerts);
   - Neon → Billing → spending limit and its email;
   - Resend, Sightengine: plan usage alerts in their dashboards (both email before a quota is reached);
   - GitHub Actions: Settings → Billing → spending limit at 0 (minutes included in the free plan).

## What to do

- **Site down**: incident.md § 1. A failed deployment: rollback.
- **5xx rate**: Sentry → the issue with the most events since the alert; if it follows a deployment, rollback.
- **Dead-letter queue not empty**: the run names the queue. Its messages failed 5 times (3 for `photo-process`). Find
  why: `pnpm exec wrangler tail legendary-shots --format json` while retrying, or Sentry. Fix, then replay or delete
  them: Cloudflare → Queues → `<name>-dlq` → *Messages* (list, retry by sending again to the main queue, or purge).
  Every consumer is idempotent: replaying a message twice does nothing more.
- **`photo-process` backed up**: the Images binding or Sightengine is slow or failing (Sentry, provider status page).
  Captures wait in `processing`; nothing to do but fix the cause.
- **Breaker tripped**: bug reports are held for the hour; look at `/admin/bug-reports` for spam.
