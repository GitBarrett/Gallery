import type {
  ActiveSecretQuestResponse,
  HallOfSeekersResponse,
  SecretAttemptResponse,
  SecretLandmarkResponse,
} from '../../../../shared/contracts/secrets'
import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { RateLimiter, RateLimitRule } from '../../../platform/rate-limiter'
import { verifySecretAnswer } from '../domain/secrets'
import type { SecretsRepository } from './ports'

// US-81.3: 10 attempts per minute, 100 per day
export const SECRETS_PER_MIN: RateLimitRule = { name: 'secrets-min', limit: 10, windowSeconds: 60 }
export const SECRETS_PER_DAY: RateLimitRule = { name: 'secrets-day', limit: 100, windowSeconds: 86_400 }
export const HALL_LIMIT = 10

export type SecretsError = { kind: 'not_found' } | { kind: 'rate_limited'; retryAfterSeconds: number }

async function hitSecretLimits(limiter: RateLimiter, questId: string, rlKey: string): Promise<SecretsError | null> {
  const minCheck = await limiter.consume(SECRETS_PER_MIN, `${questId}:${rlKey}`)
  if (!minCheck.allowed) return { kind: 'rate_limited', retryAfterSeconds: minCheck.retryAfterSeconds }
  const dayCheck = await limiter.consume(SECRETS_PER_DAY, `${questId}:${rlKey}`)
  if (!dayCheck.allowed) return { kind: 'rate_limited', retryAfterSeconds: dayCheck.retryAfterSeconds }
  return null
}

function completedResponse(
  steps: readonly { clueEn: string; clueFr: string }[],
): Result<SecretAttemptResponse, SecretsError> {
  const last = steps.at(-1)
  if (!last) return err({ kind: 'not_found' })
  return ok({ ok: true, clueEn: last.clueEn, clueFr: last.clueFr, signInToKeepProgress: false, completed: true })
}

async function advanceOrPrompt(
  repo: SecretsRepository,
  questId: string,
  badgeKey: string,
  step: { clueEn: string; clueFr: string },
  currentOrder: number,
  totalSteps: number,
  userId: string | null,
  now: Date,
): Promise<Result<SecretAttemptResponse, SecretsError>> {
  if (!userId) {
    return ok({ ok: true, clueEn: step.clueEn, clueFr: step.clueFr, signInToKeepProgress: true, completed: false })
  }
  const isLast = currentOrder >= totalSteps
  await repo.advanceProgress({
    questId,
    userId,
    nextStep: isLast ? currentOrder : currentOrder + 1,
    completedAt: isLast ? now : null,
    badgeKey: isLast ? badgeKey : null,
  })
  return ok({ ok: true, clueEn: step.clueEn, clueFr: step.clueFr, signInToKeepProgress: false, completed: isLast })
}

function matchesStep(
  step: { requiredContext: string | null; answerHmac: string } | undefined,
  answer: string,
  context: string | undefined,
  questId: string,
  secretKey: string,
): boolean {
  if (!step) return false
  if (step.requiredContext && step.requiredContext !== context) return false
  return verifySecretAnswer(answer, step.answerHmac, questId, secretKey)
}

async function resolveActiveQuest(repo: SecretsRepository, enabled: () => Promise<boolean>, slug: string) {
  if (!(await enabled())) return null
  const quest = await repo.findQuestBySlug(slug)
  return quest && quest.status === 'active' ? quest : null
}

/** US-81.1–81.5, US-81.7: verifies current step answer + context, rate-limits, advances signed-in member progress. */
export const attemptSecretStep =
  (deps: {
    repo: SecretsRepository
    limiter: RateLimiter
    clock: Clock
    secretKey: string
    enabled: () => Promise<boolean>
  }) =>
  async (cmd: {
    slug: string
    userId: string | null
    ipKey: string
    answer: string
    context?: string
  }): Promise<Result<SecretAttemptResponse, SecretsError>> => {
    const quest = await resolveActiveQuest(deps.repo, deps.enabled, cmd.slug)
    if (!quest) return err({ kind: 'not_found' })

    const limited = await hitSecretLimits(deps.limiter, quest.id, cmd.userId ?? cmd.ipKey)
    if (limited) return err(limited)

    const steps = await deps.repo.listSteps(quest.id)
    const progress = cmd.userId ? await deps.repo.getUserStep(quest.id, cmd.userId) : null
    if (progress?.completedAt) return completedResponse(steps)

    const currentOrder = progress ? progress.currentStep : 1
    const step = steps.find((s) => s.stepOrder === currentOrder)
    if (!step || !matchesStep(step, cmd.answer, cmd.context, quest.id, deps.secretKey)) {
      return ok({ ok: false })
    }

    return advanceOrPrompt(
      deps.repo,
      quest.id,
      quest.badgeKey,
      step,
      currentOrder,
      steps.length,
      cmd.userId,
      deps.clock.now(),
    )
  }

/** GET /api/secrets/landmark (US-81.11, T-74b): independent of the quest, so the map stays on every 404. */
export const getLandmark =
  (deps: { readName: () => Promise<string | null> }) => async (): Promise<SecretLandmarkResponse> => ({
    name: await deps.readName(),
  })

/** GET /api/secrets/active (US-81.1, T-74a): what the footer star and the terminal show; null when nothing is shown. */
export const getActiveQuest =
  (deps: { repo: SecretsRepository; enabled: () => Promise<boolean> }) =>
  async (): Promise<ActiveSecretQuestResponse> => {
    if (!(await deps.enabled())) return { quest: null }
    const quest = await deps.repo.findActiveQuest()
    if (!quest) return { quest: null }
    return {
      quest: {
        slug: quest.slug,
        titleEn: quest.titleEn,
        titleFr: quest.titleFr,
        introEn: quest.introEn,
        introFr: quest.introFr,
        objectNameEn: quest.objectNameEn,
        objectNameFr: quest.objectNameFr,
      },
    }
  }

export const getHallOfSeekers =
  (deps: { repo: SecretsRepository; enabled: () => Promise<boolean> }) =>
  async (query: { slug: string }): Promise<Result<HallOfSeekersResponse, SecretsError>> => {
    if (!(await deps.enabled())) return err({ kind: 'not_found' })
    const quest = await deps.repo.findQuestBySlug(query.slug)
    if (!quest || quest.status === 'draft') return err({ kind: 'not_found' })
    const rows = await deps.repo.listHall(quest.id, HALL_LIMIT)
    return ok({
      titleEn: quest.titleEn,
      titleFr: quest.titleFr,
      seekers: rows.map((r) => ({ username: r.username, completedAt: r.completedAt.toISOString() })),
    })
  }

export const withdrawFromHall =
  (deps: { repo: SecretsRepository; enabled: () => Promise<boolean> }) =>
  async (cmd: { slug: string; userId: string }): Promise<Result<void, SecretsError>> => {
    if (!(await deps.enabled())) return err({ kind: 'not_found' })
    const quest = await deps.repo.findQuestBySlug(cmd.slug)
    if (!quest) return err({ kind: 'not_found' })
    await deps.repo.hideFromHall(quest.id, cmd.userId)
    return ok(undefined)
  }
