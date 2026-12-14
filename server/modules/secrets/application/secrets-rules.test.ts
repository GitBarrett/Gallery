import { describe, expect, it, vi } from 'vitest'
import type { Actor } from '../../identity'
import {
  setAdminSecretQuestStatus,
  addAdminSecretStep,
  listAdminSecretQuests,
  type AdminSecretsRepository,
} from './admin-secrets'
import {
  attemptSecretStep,
  getActiveQuest,
  getHallOfSeekers,
  getLandmark,
  withdrawFromHall,
  SECRETS_PER_DAY,
  SECRETS_PER_MIN,
} from './secrets'
import { hashSecretAnswer } from '../domain/secrets'
import type { SecretsRepository, StoredSecretQuest, StoredSecretStep } from './ports'

const admin: Actor = {
  id: 'admin-1',
  username: 'Thrall',
  role: 'admin',
  status: 'active',
  emailVerified: true,
  mfaVerified: true,
  avatar: null,
  reauthAt: new Date('2026-12-01T00:00:00Z'),
}
const member: Actor = { ...admin, id: 'u-1', role: 'user', mfaVerified: false }
const suspendedAdmin: Actor = { ...admin, status: 'suspended' }
const KEY = 'test-secret-key-of-at-least-32-characters!!'
const NOW = new Date('2026-12-08T12:00:00Z')

const quest: StoredSecretQuest = {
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
}
const steps: StoredSecretStep[] = [
  {
    id: 's-1',
    questId: 'q-1',
    stepOrder: 1,
    requiredContext: null,
    answerHmac: hashSecretAnswer('first', 'q-1', KEY),
    clueEn: 'Clue one',
    clueFr: 'Indice un',
  },
  {
    id: 's-2',
    questId: 'q-1',
    stepOrder: 2,
    requiredContext: 'elwynn',
    answerHmac: hashSecretAnswer('second', 'q-1', KEY),
    clueEn: 'Clue two',
    clueFr: 'Indice deux',
  },
]

function makeRepo(overrides: Partial<SecretsRepository> = {}): SecretsRepository {
  return {
    findQuestBySlug: async () => quest,
    findActiveQuest: async () => quest,
    listSteps: async () => steps,
    getUserStep: async () => null,
    advanceProgress: async () => {},
    listHall: async () => [{ username: 'Ash', completedAt: NOW }],
    hideFromHall: async () => {},
    ...overrides,
  }
}

const allowAll = { consume: async () => ({ allowed: true, retryAfterSeconds: 0 }) }
const clock = { now: () => NOW }
const on = async () => true
const off = async () => false
const attempt = (repo: SecretsRepository, cmd: Partial<Parameters<ReturnType<typeof attemptSecretStep>>[0]> = {}) =>
  attemptSecretStep({ repo, limiter: allowAll, clock, secretKey: KEY, enabled: on })({
    slug: 'the-lost-shot',
    userId: 'u-1',
    ipKey: '1.2.3.4',
    answer: 'first',
    ...cmd,
  })

describe('secrets rules (US-81)', () => {
  it('US-81.1 hides a quest when the feature is off, unknown, or not active', async () => {
    expect(
      await attemptSecretStep({ repo: makeRepo(), limiter: allowAll, clock, secretKey: KEY, enabled: off })({
        slug: 'the-lost-shot',
        userId: 'u-1',
        ipKey: 'ip',
        answer: 'first',
      }),
    ).toEqual({ ok: false, error: { kind: 'not_found' } })
    expect((await attempt(makeRepo({ findQuestBySlug: async () => null }))).ok).toBe(false)
    expect(await attempt(makeRepo({ findQuestBySlug: async () => ({ ...quest, status: 'draft' }) }))).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
  })

  it('US-81.3 answers rate_limited when the per-minute or per-day window is exhausted', async () => {
    const perMinute = {
      consume: async (rule: { name: string }) =>
        rule.name === SECRETS_PER_MIN.name
          ? { allowed: false, retryAfterSeconds: 30 }
          : { allowed: true, retryAfterSeconds: 0 },
    }
    expect(
      await attemptSecretStep({ repo: makeRepo(), limiter: perMinute, clock, secretKey: KEY, enabled: on })({
        slug: 'the-lost-shot',
        userId: 'u-1',
        ipKey: 'ip',
        answer: 'first',
      }),
    ).toEqual({ ok: false, error: { kind: 'rate_limited', retryAfterSeconds: 30 } })
    const perDay = {
      consume: async (rule: { name: string }) =>
        rule.name === SECRETS_PER_DAY.name
          ? { allowed: false, retryAfterSeconds: 3600 }
          : { allowed: true, retryAfterSeconds: 0 },
    }
    expect(
      await attemptSecretStep({ repo: makeRepo(), limiter: perDay, clock, secretKey: KEY, enabled: on })({
        slug: 'the-lost-shot',
        userId: null,
        ipKey: 'ip',
        answer: 'first',
      }),
    ).toEqual({ ok: false, error: { kind: 'rate_limited', retryAfterSeconds: 3600 } })
  })

  it('US-81.2 says the answer is wrong without advancing, and for a step already passed', async () => {
    const advanceProgress = vi.fn(async () => {})
    expect(await attempt(makeRepo({ advanceProgress }), { answer: 'nope' })).toEqual({ ok: true, value: { ok: false } })
    expect(advanceProgress).not.toHaveBeenCalled()
    // The member already did step 2 (current step 3 does not exist): wrong answer, nothing advances
    expect(
      await attempt(makeRepo({ getUserStep: async () => ({ currentStep: 3, completedAt: null }) }), {
        answer: 'second',
      }),
    ).toEqual({ ok: true, value: { ok: false } })
  })

  it('US-81.4 requires the step context, and checks it before the answer', async () => {
    const repo = makeRepo({ getUserStep: async () => ({ currentStep: 2, completedAt: null }) })
    expect(await attempt(repo, { answer: 'second' })).toEqual({ ok: true, value: { ok: false } })
    expect(await attempt(repo, { answer: 'second', context: 'orgrimmar' })).toEqual({
      ok: true,
      value: { ok: false },
    })
    const advanced = await attempt(repo, { answer: 'second', context: 'elwynn' })
    expect(advanced).toEqual({
      ok: true,
      value: { ok: true, clueEn: 'Clue two', clueFr: 'Indice deux', signInToKeepProgress: false, completed: true },
    })
  })

  it('US-81.5 completes the quest for a member who already finished it, without advancing again', async () => {
    const advanceProgress = vi.fn(async () => {})
    const repo = makeRepo({
      advanceProgress,
      getUserStep: async () => ({ currentStep: 2, completedAt: NOW }),
    })
    const res = await attempt(repo, { answer: 'anything' })
    expect(res).toEqual({
      ok: true,
      value: { ok: true, clueEn: 'Clue two', clueFr: 'Indice deux', signInToKeepProgress: false, completed: true },
    })
    expect(advanceProgress).not.toHaveBeenCalled()
  })

  it('US-81.5 refuses a completed quest that has no steps', async () => {
    const repo = makeRepo({
      listSteps: async () => [],
      getUserStep: async () => ({ currentStep: 1, completedAt: NOW }),
    })
    expect(await attempt(repo)).toEqual({ ok: false, error: { kind: 'not_found' } })
  })

  it('US-81.7 asks a visitor to sign in to keep progress, without storing anything', async () => {
    const advanceProgress = vi.fn(async () => {})
    const res = await attempt(makeRepo({ advanceProgress }), { userId: null, answer: 'first' })
    expect(res).toEqual({
      ok: true,
      value: { ok: true, clueEn: 'Clue one', clueFr: 'Indice un', signInToKeepProgress: true, completed: false },
    })
    expect(advanceProgress).not.toHaveBeenCalled()
  })

  it('US-81.1 moves a member to the next step, and to completion on the last one', async () => {
    const advanceProgress = vi.fn(async () => {})
    const first = await attempt(makeRepo({ advanceProgress }), { answer: 'first' })
    expect(first.ok && first.value.ok && first.value.completed).toBe(false)
    expect(advanceProgress).toHaveBeenLastCalledWith({
      questId: 'q-1',
      userId: 'u-1',
      nextStep: 2,
      completedAt: null,
      badgeKey: null,
    })
    const last = await attempt(
      makeRepo({ advanceProgress, getUserStep: async () => ({ currentStep: 2, completedAt: null }) }),
      {
        answer: 'second',
        context: 'elwynn',
      },
    )
    expect(last.ok && last.value.ok && last.value.completed).toBe(true)
    expect(advanceProgress).toHaveBeenLastCalledWith({
      questId: 'q-1',
      userId: 'u-1',
      nextStep: 2,
      completedAt: NOW,
      badgeKey: 'secret_keeper',
    })
  })

  it('US-81.6 lists the hall of seekers, and hides it while off or for a draft', async () => {
    expect(await getHallOfSeekers({ repo: makeRepo(), enabled: off })({ slug: 'the-lost-shot' })).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
    expect(
      await getHallOfSeekers({
        repo: makeRepo({ findQuestBySlug: async () => ({ ...quest, status: 'draft' }) }),
        enabled: on,
      })({
        slug: 'the-lost-shot',
      }),
    ).toEqual({ ok: false, error: { kind: 'not_found' } })
    const hall = await getHallOfSeekers({ repo: makeRepo(), enabled: on })({ slug: 'the-lost-shot' })
    expect(hall.ok && hall.value.seekers).toEqual([{ username: 'Ash', completedAt: NOW.toISOString() }])
  })

  it('US-81.6 lets a member leave the hall, and refuses when the feature or the quest is missing', async () => {
    const hideFromHall = vi.fn(async () => {})
    expect(
      await withdrawFromHall({ repo: makeRepo({ hideFromHall }), enabled: on })({
        slug: 'the-lost-shot',
        userId: 'u-1',
      }),
    ).toEqual({
      ok: true,
      value: undefined,
    })
    expect(hideFromHall).toHaveBeenCalledWith('q-1', 'u-1')
    expect(await withdrawFromHall({ repo: makeRepo(), enabled: off })({ slug: 'x', userId: 'u-1' })).toEqual({
      ok: false,
      error: { kind: 'not_found' },
    })
    expect(
      await withdrawFromHall({ repo: makeRepo({ findQuestBySlug: async () => null }), enabled: on })({
        slug: 'x',
        userId: 'u-1',
      }),
    ).toEqual({ ok: false, error: { kind: 'not_found' } })
  })
})

describe('admin secrets rules (US-81.6)', () => {
  const adminRepo = (over: Partial<AdminSecretsRepository> = {}): AdminSecretsRepository => ({
    listQuests: async () => [],
    findBySlug: async () => null,
    findById: async () => ({
      ...quest,
      stepsCount: 0,
      introEn: null,
      introFr: null,
      objectNameEn: null,
      objectNameFr: null,
    }),
    createQuest: async (input) => ({
      id: 'q-1',
      slug: input.slug,
      titleEn: input.titleEn,
      titleFr: input.titleFr,
      badgeKey: input.badgeKey,
      status: 'draft',
      stepsCount: 0,
      introEn: null,
      introFr: null,
      objectNameEn: null,
      objectNameFr: null,
    }),
    upsertStep: async () => {},
    setStatus: async () => null,
    setTexts: async () => null,
    audit: async () => {},
    ...over,
  })

  it('US-55 refuses the secrets admin to a member, and lists quests to an admin', async () => {
    expect(await listAdminSecretQuests({ repo: adminRepo() })({ actor: member })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'role' },
    })
    expect(await listAdminSecretQuests({ repo: adminRepo() })({ actor: admin })).toEqual({ ok: true, value: [] })
  })

  it('US-55 refuses a suspended admin on step and status changes, and an unknown quest', async () => {
    const repo = adminRepo() as unknown as Parameters<typeof addAdminSecretStep>[0]['repo']
    const step = {
      actor: suspendedAdmin,
      questId: 'q-1',
      stepOrder: 1,
      triggerType: 'text',
      answer: 'a',
      clueEn: 'c',
      clueFr: 'c',
    }
    expect(await addAdminSecretStep({ repo, secretKey: KEY })(step)).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'suspended' },
    })
    expect(await addAdminSecretStep({ repo, secretKey: KEY })({ ...step, actor: member })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'role' },
    })
    expect(
      await addAdminSecretStep({ repo: adminRepo({ findById: async () => null }) as never, secretKey: KEY })({
        ...step,
        actor: admin,
      }),
    ).toEqual({ ok: false, error: { kind: 'not_found' } })
    expect(
      await setAdminSecretQuestStatus({ repo: adminRepo() as never })({
        actor: suspendedAdmin,
        questId: 'q-1',
        status: 'active',
      }),
    ).toEqual({ ok: false, error: { kind: 'forbidden', reason: 'suspended' } })
    expect(
      await setAdminSecretQuestStatus({ repo: adminRepo() as never })({
        actor: member,
        questId: 'q-1',
        status: 'active',
      }),
    ).toEqual({ ok: false, error: { kind: 'forbidden', reason: 'role' } })
    expect(
      await setAdminSecretQuestStatus({ repo: adminRepo() as never })({
        actor: admin,
        questId: 'missing',
        status: 'closed',
      }),
    ).toEqual({ ok: false, error: { kind: 'not_found' } })
  })

  it('US-81.6 changes a quest status and audits it', async () => {
    const audit = vi.fn(async () => {})
    const res = await setAdminSecretQuestStatus({
      repo: adminRepo({
        setStatus: async () => ({ ...quest, status: 'closed', stepsCount: 2 }),
        audit,
      }) as never,
    })({ actor: admin, questId: 'q-1', status: 'closed' })
    expect(res.ok && res.value.status).toBe('closed')
    expect(audit).toHaveBeenCalledWith('admin-1', 'secrets.quest.closed', 'q-1')
  })
})

describe('the active quest (US-81.1, T-74a)', () => {
  it('US-81.1 gives the slug, the titles and the intros of the active quest, and nothing while the feature is off', async () => {
    const intro = { ...quest, introEn: 'Intro EN', introFr: 'Intro FR' }
    const repo = makeRepo({ findActiveQuest: async () => intro })
    expect(await getActiveQuest({ repo, enabled: async () => true })()).toEqual({
      quest: {
        slug: quest.slug,
        titleEn: quest.titleEn,
        titleFr: quest.titleFr,
        introEn: 'Intro EN',
        introFr: 'Intro FR',
        objectNameEn: null,
        objectNameFr: null,
      },
    })
    expect(await getActiveQuest({ repo, enabled: async () => false })()).toEqual({ quest: null })
    expect(
      await getActiveQuest({ repo: makeRepo({ findActiveQuest: async () => null }), enabled: async () => true })(),
    ).toEqual({
      quest: null,
    })
  })
})

describe('the loot object of the quest (US-80.1, T-74d)', () => {
  it('US-80.1 gives the object name of the active quest in both languages', async () => {
    const named = { ...quest, objectNameEn: 'Sample Object', objectNameFr: 'Objet factice' }
    const repo = makeRepo({ findActiveQuest: async () => named })
    const { quest: active } = await getActiveQuest({ repo, enabled: async () => true })()
    expect(active).toMatchObject({ objectNameEn: 'Sample Object', objectNameFr: 'Objet factice' })
  })
})

describe('the treasure map landmark (US-81.11, T-74b)', () => {
  it('US-81.11 gives the place name set by the admin, or null until it is set, whatever the quest state', async () => {
    expect(await getLandmark({ readName: async () => 'Sample place' })()).toEqual({ name: 'Sample place' })
    expect(await getLandmark({ readName: async () => null })()).toEqual({ name: null })
  })
})
