import { describe, expect, it, vi } from 'vitest'
import type { Actor } from '../../identity'
import { addAdminSecretStep, createAdminSecretQuest, type AdminSecretsRepository } from './admin-secrets'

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
      }),
      createQuest: async (input) => ({ id: 'q-1', ...input, status: 'draft', stepsCount: 0 }),
      upsertStep,
      setStatus: async () => null,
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
