import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import { buildDigestEmail, signDigestUnsubscribe, verifyDigestUnsubscribe } from '../domain/digest'
import type { DigestRepository } from './ports'

export interface DigestMailer {
  send(message: { to: string; subject: string; text: string; html?: string }): Promise<void>
}

const WEEK_MS = 7 * 24 * 60 * 60_000

/**
 * Sends Monday 08:00 UTC weekly notification digest emails (US-36.1, US-36.2, T-62):
 * gated by `features.weeklyDigest`; skips members with 0 unread notifications.
 */
export const sendWeeklyDigests =
  (deps: {
    repo: DigestRepository
    mailer: DigestMailer
    clock: Clock
    secret: string
    siteUrl: string
    enabled: () => Promise<boolean>
  }) =>
  async (): Promise<{ sent: number }> => {
    if (!(await deps.enabled())) return { sent: 0 }
    const since = new Date(deps.clock.now().getTime() - WEEK_MS)
    const candidates = await deps.repo.digestCandidates(since)
    let sent = 0
    for (const candidate of candidates) {
      if (candidate.totalUnread <= 0) continue
      const token = signDigestUnsubscribe(candidate.userId, deps.secret)
      const unsubscribeUrl = `${deps.siteUrl.replace(/\/$/, '')}/api/notifications/digest/unsubscribe?token=${encodeURIComponent(token)}`
      const mail = buildDigestEmail({
        username: candidate.username,
        locale: candidate.locale,
        totalUnread: candidate.totalUnread,
        byType: candidate.byType,
        siteUrl: deps.siteUrl,
        unsubscribeUrl,
      })
      await deps.mailer.send({ to: candidate.email, ...mail })
      sent += 1
    }
    return { sent }
  }

/** One-click unsubscribe without sign-in (US-36.1). */
export const unsubscribeWeeklyDigest =
  (deps: { repo: DigestRepository; secret: string }) =>
  async (cmd: { token: string }): Promise<Result<void, { kind: 'invalid'; field: string; reason: string }>> => {
    const userId = verifyDigestUnsubscribe(cmd.token, deps.secret)
    if (!userId) return err({ kind: 'invalid', field: 'token', reason: 'invalid' })
    await deps.repo.disableWeeklyDigest(userId)
    return ok(undefined)
  }
