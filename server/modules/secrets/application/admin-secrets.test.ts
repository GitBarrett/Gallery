import { describe, expect, it, vi } from 'vitest'
import type { Actor } from '../../identity'
import {
  addAdminSecretStep,
  createAdminSecretQuest,
  setAdminSecretQuestTexts,
  type AdminSecretsRepository,
} from './admin-secrets'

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

describe('admin secrets (US-81.6, T-74)', () => {
  it('stores step answer only as HMAC-SHA256 and audits every admin action', async () => {
    const upsertStep = vi.fn(async () => {})
    const audit = vi.fn(async () => {})
    const repo: AdminSecretsRepository = {
      listQuests: async () => [],
      findBySlug: async () => null,
      findById: async () => ({
        id: 'q-1',
        slug: 'the-lost-shot',
        titleEn: 'The Lost Shot',
        titleFr: 'La Capture Perdue',
        badgeKey: 'secret_keeper',
        status: 'draft',
        stepsCount: 0,
        introEn: null,
        introFr: null,
        objectNameEn: null,
        objectNameFr: null,
      }),
      createQuest: async (input) => ({
        id: 'q-1',
        ...input,
        status: 'draft',
        stepsCount: 0,
        introEn: null,
        introFr: null,
        objectNameEn: null,
        objectNameFr: null,
      }),
      upsertStep,
      setStatus: async () => null,
      setTexts: async () => null,
      audit,
    }

    const created = await createAdminSecretQuest({ repo })({
      actor: admin,
      slug: 'the-lost-shot',
      titleEn: 'The Lost Shot',
      titleFr: 'La Capture Perdue',
      badgeKey: 'secret_keeper',
    })
    expect(created.ok).toBe(true)
    expect(audit).toHaveBeenCalledWith('admin-1', 'secrets.quest.create', 'q-1')

    const stepRes = await addAdminSecretStep({ repo, secretKey: 'sec' })({
      actor: admin,
      questId: 'q-1',
      stepOrder: 1,
      triggerType: 'text',
      answer: 'secret-word',
      clueEn: 'Next clue',
      clueFr: 'Indice suivant',
    })
    expect(stepRes).toEqual({ ok: true, value: undefined })
    const saved = (upsertStep.mock.calls[0] as unknown as [{ answerHmac: string }])[0]
    expect(saved.answerHmac).not.toContain('secret-word')
    expect(saved.answerHmac).toMatch(/^[0-9a-f]{64}$/)
    expect(audit).toHaveBeenCalledWith('admin-1', 'secrets.step.upsert', 'q-1')
  })
})

describe('admin quest texts (US-81.6, T-74e)', () => {
  const view = {
    id: 'q-1',
    slug: 'test-quest',
    titleEn: 'Test quest',
    titleFr: 'Quête test',
    badgeKey: 'secret_keeper',
    status: 'draft' as const,
    stepsCount: 0,
    introEn: null,
    introFr: null,
    objectNameEn: null,
    objectNameFr: null,
  }

  it('US-81.6 stores the intros and loot names, empty texts as null, and audits the change', async () => {
    const setTexts = vi.fn(async (_id: string, texts: object) => ({ ...view, ...texts }))
    const audit = vi.fn(async () => {})
    const repo: AdminSecretsRepository = {
      listQuests: async () => [],
      findBySlug: async () => null,
      findById: async () => view,
      createQuest: async (input) => ({ ...view, ...input }),
      upsertStep: async () => {},
      setStatus: async () => null,
      setTexts,
      audit,
    }

    const result = await setAdminSecretQuestTexts({ repo })({
      actor: admin,
      questId: 'q-1',
      introEn: 'Sample intro',
      introFr: null,
      objectNameEn: 'Sample Object',
      objectNameFr: null,
    })

    expect(result).toMatchObject({ ok: true, value: { introEn: 'Sample intro', objectNameEn: 'Sample Object' } })
    expect(setTexts).toHaveBeenCalledWith('q-1', {
      introEn: 'Sample intro',
      introFr: null,
      objectNameEn: 'Sample Object',
      objectNameFr: null,
    })
    expect(audit).toHaveBeenCalledWith('admin-1', 'secrets.quest.texts', 'q-1')
  })

  it('US-81.6 refuses a moderator and an unknown quest', async () => {
    const repo: AdminSecretsRepository = {
      listQuests: async () => [],
      findBySlug: async () => null,
      findById: async () => null,
      createQuest: async (input) => ({ ...view, ...input }),
      upsertStep: async () => {},
      setStatus: async () => null,
      setTexts: async () => null,
      audit: async () => {},
    }
    const moderator = { ...admin, role: 'moderator' as const }
    const texts = { introEn: null, introFr: null, objectNameEn: null, objectNameFr: null }

    expect(await setAdminSecretQuestTexts({ repo })({ actor: moderator, questId: 'q-1', ...texts })).toMatchObject({
      ok: false,
      error: { kind: 'forbidden', reason: 'role' },
    })
    expect(await setAdminSecretQuestTexts({ repo })({ actor: admin, questId: 'q-9', ...texts })).toMatchObject({
      ok: false,
      error: { kind: 'not_found' },
    })
  })
})
