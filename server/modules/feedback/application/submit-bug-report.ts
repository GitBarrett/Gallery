import { isCaptureType, SNIFF_BYTES, sniffType } from '../../../../shared/domain/capture-file'
import {
  BUG_REPORT_MAX_SCREENSHOT_BYTES,
  formatBugReportReference,
  normalizeBugReportText,
  validateBugReportBody,
  type BugReportCategory,
} from '../../../../shared/domain/feedback'
import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { IdGenerator } from '../../../platform/ids'
import type { AttemptCounter } from '../../../platform/rate-limiter'
import type { DomainEvent, UnitOfWork } from '../../../platform/unit-of-work'
import type { Actor } from '../../identity'
import {
  BUG_REPORT_BREAKER_PER_HOUR,
  BUG_REPORT_DUPLICATE_WINDOW_DAYS,
  BUG_REPORT_SPAM_THRESHOLD,
  canSubmitCategory,
  feedbackIncomingKey,
  isBotSubmission,
  rateLimitPlanFor,
  sanitizePageUrl,
  sanitizeUserAgent,
  type FeedbackRatePlan,
} from '../domain/rules'
import type { BugReportRepository, BugReportStatus, FeedbackHumanVerifier, FeedbackObjectStorage } from './ports'

export type FeedbackError =
  | { kind: 'invalid'; field: 'body' | 'turnstileToken' | 'screenshot'; reason: string }
  | { kind: 'forbidden'; reason: 'category_forbidden' | 'bug_report_disabled' }
  | { kind: 'too_large' }
  | { kind: 'rate_limited'; retryAfterSeconds: number }

export interface ScreenshotInput {
  bytes: Uint8Array
  declaredType?: string
}

export interface SubmitBugReportCommand {
  actor: Actor | null
  ip: string | undefined
  userAgent: string | undefined
  category: BugReportCategory
  body: string
  pageUrl?: string
  turnstileToken: string
  honeypot?: string
  elapsedMs: number
  screenshot?: ScreenshotInput
}

export interface SubmitBugReportResult {
  reference: string
  status: Extract<BugReportStatus, 'queued' | 'duplicate' | 'held'>
}

interface Deps {
  repo: BugReportRepository
  uow: UnitOfWork<BugReportRepository>
  limiter: AttemptCounter
  human: FeedbackHumanVerifier
  storage: FeedbackObjectStorage
  hmac: (value: string) => Promise<string>
  ids: IdGenerator
  clock: Clock
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

function validateScreenshot(screenshot: ScreenshotInput | undefined): Result<Uint8Array | null, FeedbackError> {
  if (!screenshot) return ok(null)
  if (screenshot.bytes.length === 0) return err({ kind: 'invalid', field: 'screenshot', reason: 'empty' })
  if (screenshot.bytes.length > BUG_REPORT_MAX_SCREENSHOT_BYTES) return err({ kind: 'too_large' })
  const sniffed = sniffType(screenshot.bytes.subarray(0, SNIFF_BYTES))
  const declared = screenshot.declaredType?.split(';')[0]?.trim().toLowerCase()
  const declaredInvalid = Boolean(declared && (!isCaptureType(declared) || declared !== sniffed))
  if (!sniffed || declaredInvalid) return err({ kind: 'invalid', field: 'screenshot', reason: 'unsupported_type' })
  return ok(screenshot.bytes)
}

async function checkAccess(
  deps: Pick<Deps, 'repo'>,
  cmd: SubmitBugReportCommand,
): Promise<Result<void, FeedbackError>> {
  const categoryAllowed = canSubmitCategory(cmd.actor, cmd.category)
  if (!categoryAllowed.ok) return err({ kind: 'forbidden', reason: categoryAllowed.error })
  if (cmd.actor && (await deps.repo.countSpamByUser(cmd.actor.id)) >= BUG_REPORT_SPAM_THRESHOLD) {
    return err({ kind: 'forbidden', reason: 'bug_report_disabled' })
  }
  return ok(undefined)
}

async function consumeLimits(limiter: AttemptCounter, plan: FeedbackRatePlan): Promise<Result<void, FeedbackError>> {
  for (const rule of plan.rules) {
    const decision = await limiter.peek(rule, plan.subject)
    if (!decision.allowed) return err({ kind: 'rate_limited', retryAfterSeconds: decision.retryAfterSeconds })
  }
  for (const rule of plan.rules) {
    const decision = await limiter.consume(rule, plan.subject)
    if (!decision.allowed) return err({ kind: 'rate_limited', retryAfterSeconds: decision.retryAfterSeconds })
  }
  return ok(undefined)
}

async function decideStatus(
  repo: BugReportRepository,
  publish: (event: DomainEvent) => void,
  reportId: string,
  fingerprint: string,
  now: Date,
): Promise<{ status: SubmitBugReportResult['status']; duplicateOf: string | null }> {
  const duplicateSince = new Date(now.getTime() - BUG_REPORT_DUPLICATE_WINDOW_DAYS * 86_400_000)
  const duplicate = await repo.findRecentDuplicate(fingerprint, duplicateSince)
  if (duplicate) {
    publish({ topic: 'feedback', payload: { bugReportId: reportId } })
    return { status: 'duplicate', duplicateOf: duplicate.id }
  }
  const hourAgo = new Date(now.getTime() - 3600_000)
  if ((await repo.countRecentNonDuplicate(hourAgo)) >= BUG_REPORT_BREAKER_PER_HOUR) {
    if (!(await repo.hasHeldReportSince(hourAgo))) {
      for (const adminId of await repo.findActiveAdminIds()) {
        publish({ topic: 'emails', payload: { template: 'feedback_breaker', userId: adminId } })
      }
    }
    return { status: 'held', duplicateOf: null }
  }
  publish({ topic: 'feedback', payload: { bugReportId: reportId } })
  return { status: 'queued', duplicateOf: null }
}

async function validateAndRateLimit(
  deps: Deps,
  cmd: SubmitBugReportCommand,
  now: Date,
): Promise<Result<{ body: string; ipHash: string; screenshotType: string | null }, FeedbackError>> {
  if (!cmd.turnstileToken.trim() || !(await deps.human(cmd.turnstileToken, cmd.ip))) {
    return err({ kind: 'invalid', field: 'turnstileToken', reason: 'failed' })
  }
  const body = validateBugReportBody(cmd.body)
  if (!body.ok) return err({ kind: 'invalid', field: 'body', reason: body.error })
  const shot = validateScreenshot(cmd.screenshot)
  if (!shot.ok) return shot
  const ipHash = await deps.hmac(cmd.ip ?? 'unknown')
  const createdAt = cmd.actor ? await deps.repo.accountCreatedAt(cmd.actor.id) : null
  const limited = await consumeLimits(deps.limiter, rateLimitPlanFor(cmd.actor, createdAt, ipHash, now))
  if (!limited.ok) return limited
  const screenshotType = shot.value ? sniffType(shot.value.subarray(0, SNIFF_BYTES)) : null
  return ok({ body: body.value, ipHash, screenshotType })
}

async function uploadScreenshot(
  storage: FeedbackObjectStorage,
  reportId: string,
  screenshot: ScreenshotInput | undefined,
  screenshotType: string | null,
): Promise<string | null> {
  if (!screenshot || !screenshotType) return null
  const key = feedbackIncomingKey(reportId)
  await storage.put(key, screenshot.bytes, { bytes: screenshot.bytes.length, contentType: screenshotType })
  return key
}

async function persistReport(
  deps: Pick<Deps, 'uow' | 'storage'>,
  cmd: SubmitBugReportCommand,
  reportId: string,
  meta: { body: string; ipHash: string; screenshotKey: string | null; now: Date },
): Promise<SubmitBugReportResult['status']> {
  const fingerprint = await sha256Hex(normalizeBugReportText(meta.body))
  try {
    const { status } = await deps.uow.run(async (repo, publish) => {
      const outcome = await decideStatus(repo, publish, reportId, fingerprint, meta.now)
      await repo.create({
        id: reportId,
        userId: cmd.actor?.id ?? null,
        ipHash: meta.ipHash,
        category: cmd.category,
        body: meta.body,
        pageUrl: sanitizePageUrl(cmd.pageUrl),
        userAgent: sanitizeUserAgent(cmd.userAgent),
        screenshotKey: meta.screenshotKey,
        fingerprint,
        duplicateOf: outcome.duplicateOf,
        status: outcome.status,
        createdAt: meta.now,
      })
      return outcome
    })
    return status
  } catch (error) {
    if (meta.screenshotKey) await deps.storage.delete(meta.screenshotKey).catch(() => {})
    throw error
  }
}

/**
 * Bug report reception (US-60, T-54a): neutral drop on bot trap, access & 3-spam check, Turnstile,
 * content & screenshot validation, tiered rate limits, 7-day duplicate fingerprint, 30/h circuit breaker, outbox.
 */
export const submitBugReport =
  (deps: Deps) =>
  async (cmd: SubmitBugReportCommand): Promise<Result<SubmitBugReportResult, FeedbackError>> => {
    const now = deps.clock.now()
    if (isBotSubmission(cmd.honeypot, cmd.elapsedMs)) {
      return ok({ reference: formatBugReportReference(deps.ids.next(), now), status: 'queued' })
    }
    const access = await checkAccess(deps, cmd)
    if (!access.ok) return access
    const validated = await validateAndRateLimit(deps, cmd, now)
    if (!validated.ok) return validated

    const reportId = deps.ids.next()
    const { body, ipHash, screenshotType } = validated.value
    const screenshotKey = await uploadScreenshot(deps.storage, reportId, cmd.screenshot, screenshotType)
    const status = await persistReport(deps, cmd, reportId, { body, ipHash, screenshotKey, now })
    return ok({ reference: formatBugReportReference(reportId, now), status })
  }
