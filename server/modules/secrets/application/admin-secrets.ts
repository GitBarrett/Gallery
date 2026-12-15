import type { AdminSecretQuestView } from '../../../../shared/contracts/secrets'
import { err, ok, type Result } from '../../../../shared/domain/result'
import { notSanctioned, requireRole, type Actor, type PolicyDenial } from '../../identity'
import { hashSecretAnswer } from '../domain/secrets'

export type AdminSecretsError = PolicyDenial | { kind: 'not_found' } | { kind: 'conflict'; reason: string }

export interface AdminSecretsRepository {
  listQuests(): Promise<AdminSecretQuestView[]>
  findBySlug(slug: string): Promise<AdminSecretQuestView | null>
  findById(id: string): Promise<AdminSecretQuestView | null>
  createQuest(input: {
    slug: string
    titleEn: string
    titleFr: string
    badgeKey: string
    startsAt: Date | null
    endsAt: Date | null
  }): Promise<AdminSecretQuestView>
  upsertStep(input: {
    questId: string
    stepOrder: number
    triggerType: string
    requiredContext: string | null
    answerHmac: string
    clueEn: string
    clueFr: string
  }): Promise<void>
  setStatus(id: string, status: 'active' | 'closed'): Promise<AdminSecretQuestView | null>
  setTexts(
    id: string,
    texts: { introEn: string | null; introFr: string | null; objectNameEn: string | null; objectNameFr: string | null },
  ): Promise<AdminSecretQuestView | null>
  audit(actorId: string, action: string, targetId: string): Promise<void>
}

export const listAdminSecretQuests =
  (deps: { repo: AdminSecretsRepository }) =>
  async (cmd: { actor: Actor }): Promise<Result<AdminSecretQuestView[], AdminSecretsError>> => {
    const admin = requireRole(cmd.actor, 'admin')
    if (!admin.ok) return admin
    return ok(await deps.repo.listQuests())
  }

export const createAdminSecretQuest =
  (deps: { repo: AdminSecretsRepository }) =>
  async (cmd: {
    actor: Actor
    slug: string
    titleEn: string
    titleFr: string
    badgeKey: string
    startsAt?: string | null
    endsAt?: string | null
  }): Promise<Result<AdminSecretQuestView, AdminSecretsError>> => {
    const admin = requireRole(cmd.actor, 'admin')
    if (!admin.ok) return admin
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active
    if (await deps.repo.findBySlug(cmd.slug)) {
      return err({ kind: 'conflict', reason: 'slug_taken' })
    }
    const created = await deps.repo.createQuest({
      slug: cmd.slug,
      titleEn: cmd.titleEn,
      titleFr: cmd.titleFr,
      badgeKey: cmd.badgeKey,
      startsAt: cmd.startsAt ? new Date(cmd.startsAt) : null,
      endsAt: cmd.endsAt ? new Date(cmd.endsAt) : null,
    })
    await deps.repo.audit(cmd.actor.id, 'secrets.quest.create', created.id)
    return ok(created)
  }

/** US-81.6: stores answer only as HMAC-SHA256, never in plaintext; audits action. */
export const addAdminSecretStep =
  (deps: { repo: AdminSecretsRepository; secretKey: string }) =>
  async (cmd: {
    actor: Actor
    questId: string
    stepOrder: number
    triggerType: string
    requiredContext?: string | null
    answer: string
    clueEn: string
    clueFr: string
  }): Promise<Result<void, AdminSecretsError>> => {
    const admin = requireRole(cmd.actor, 'admin')
    if (!admin.ok) return admin
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active
    const quest = await deps.repo.findById(cmd.questId)
    if (!quest) return err({ kind: 'not_found' })

    const answerHmac = hashSecretAnswer(cmd.answer, quest.id, deps.secretKey)
    await deps.repo.upsertStep({
      questId: quest.id,
      stepOrder: cmd.stepOrder,
      triggerType: cmd.triggerType,
      requiredContext: cmd.requiredContext ?? null,
      answerHmac,
      clueEn: cmd.clueEn,
      clueFr: cmd.clueFr,
    })
    await deps.repo.audit(cmd.actor.id, 'secrets.step.upsert', quest.id)
    return ok(undefined)
  }

export const setAdminSecretQuestStatus =
  (deps: { repo: AdminSecretsRepository }) =>
  async (cmd: {
    actor: Actor
    questId: string
    status: 'active' | 'closed'
  }): Promise<Result<AdminSecretQuestView, AdminSecretsError>> => {
    const admin = requireRole(cmd.actor, 'admin')
    if (!admin.ok) return admin
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active
    const updated = await deps.repo.setStatus(cmd.questId, cmd.status)
    if (!updated) return err({ kind: 'not_found' })
    await deps.repo.audit(cmd.actor.id, `secrets.quest.${cmd.status}`, updated.id)
    return ok(updated)
  }

/** US-81.6 (T-74e): the intro and the loot names of a quest; an empty text is stored as null; audited. */
export const setAdminSecretQuestTexts =
  (deps: { repo: AdminSecretsRepository }) =>
  async (cmd: {
    actor: Actor
    questId: string
    introEn: string | null
    introFr: string | null
    objectNameEn: string | null
    objectNameFr: string | null
  }): Promise<Result<AdminSecretQuestView, AdminSecretsError>> => {
    const admin = requireRole(cmd.actor, 'admin')
    if (!admin.ok) return admin
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active
    const texts = {
      introEn: cmd.introEn || null,
      introFr: cmd.introFr || null,
      objectNameEn: cmd.objectNameEn || null,
      objectNameFr: cmd.objectNameFr || null,
    }
    const updated = await deps.repo.setTexts(cmd.questId, texts)
    if (!updated) return err({ kind: 'not_found' })
    await deps.repo.audit(cmd.actor.id, 'secrets.quest.texts', updated.id)
    return ok(updated)
  }
