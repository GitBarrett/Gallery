import { describe, expect, it, vi } from 'vitest'
import { fixedClock } from '../../../../tests/fakes/fixed-clock'
import type { RateLimiter } from '../../../platform/rate-limiter'
import { hashSecretAnswer } from '../domain/secrets'
import { attemptSecretStep } from './secrets'
import type { SecretsRepository } from './ports'

const limiter: RateLimiter = {
  consume: async () => ({ allowed: true }),
}

describe('secrets application (T-73, US-81)', () => {
  it('US-81.1-81.5 enforces order, context, visitor sign-in prompt, and awards badge on completion', async () => {
    const advanceProgress = vi.fn()
    const steps = [
      {
        id: 's-1',
        questId: 'q-1',
        stepOrder: 1,
        requiredContext: null,
        answerHmac: hashSecretAnswer('dawn', 'q-1', 'sec'),
        clueEn: 'Step 2 clue',
        clueFr: 'Indice 2',
      },
      {
        id: 's-2',
        questId: 'q-1',
        stepOrder: 2,
        requiredContext: 'photo-42',
        answerHmac: hashSecretAnswer('konami', 'q-1', 'sec'),
        clueEn: 'Victory!',
        clueFr: 'Victoire !',
      },
    ]
    let currentStep = 1
    const repo: SecretsRepository = {
      findQuestBySlug: async () => ({
        id: 'q-1',
        slug: 'the-lost-shot',
        titleEn: 'The Lost Shot',
        titleFr: 'La Capture Perdue',
        introEn: null,
        introFr: null,
        objectNameEn: null,
        objectNameFr: null,
        badgeKey: 'secret_keeper',
        status: 'active',
      }),
      findActiveQuest: async () => null,
      listSteps: async () => steps,
      getUserStep: async () => ({ currentStep, completedAt: null }),
      advanceProgress: async (input) => {
        advanceProgress(input)
        currentStep = input.nextStep
      },
      listHall: async () => [],
      hideFromHall: async () => {},
    }

    const run = attemptSecretStep({
      repo,
      limiter,
      clock: fixedClock('2026-12-07T00:00:00Z'),
      secretKey: 'sec',
      enabled: async () => true,
    })

    // Visitor solves step 1 -> clue returned with signInToKeepProgress: true, no DB write
    expect(await run({ slug: 'the-lost-shot', userId: null, ipKey: 'ip1', answer: 'dawn' })).toEqual({
      ok: true,
      value: { ok: true, clueEn: 'Step 2 clue', clueFr: 'Indice 2', signInToKeepProgress: true, completed: false },
    })
    expect(advanceProgress).not.toHaveBeenCalled()

    // Signed-in member solves step 1 -> advances to step 2
    await run({ slug: 'the-lost-shot', userId: 'u-1', ipKey: 'ip1', answer: 'dawn' })
    expect(currentStep).toBe(2)

    // Step 2 without requiredContext fails cleanly with { ok: false }
    expect(await run({ slug: 'the-lost-shot', userId: 'u-1', ipKey: 'ip1', answer: 'konami' })).toEqual({
      ok: true,
      value: { ok: false },
    })

    // Step 2 with requiredContext completes quest & awards badge
    const fin = await run({
      slug: 'the-lost-shot',
      userId: 'u-1',
      ipKey: 'ip1',
      answer: 'konami',
      context: 'photo-42',
    })
    expect(fin).toEqual({
      ok: true,
      value: { ok: true, clueEn: 'Victory!', clueFr: 'Victoire !', signInToKeepProgress: false, completed: true },
    })
  })
})
