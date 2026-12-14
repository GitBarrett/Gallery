import { err, ok, type Result } from '../../../../shared/domain/result'
import { requireReauth, requireRole, type Actor, type PolicyDenial } from '../../identity'

// US-81.9 (T-74c): an admin marks one word of a capture caption as a quest word. Admin with MFA and a recent
// reauthentication only; the word is not written to the audit trail, only the capture.
export type QuestHighlightError = PolicyDenial | { kind: 'not_found' } | { kind: 'conflict'; reason: 'not_in_caption' }

export interface QuestHighlightRepository {
  findCaption(photoId: string): Promise<{ caption: string | null } | null>
  setQuestHighlight(photoId: string, highlight: string | null): Promise<void>
  audit(actorId: string, action: string, targetId: string): Promise<void>
}

export const setQuestHighlight =
  (deps: { repo: QuestHighlightRepository; clock: { now(): Date } }) =>
  async (cmd: {
    actor: Actor
    photoId: string
    highlight: string | null
  }): Promise<Result<void, QuestHighlightError>> => {
    const admin = requireRole(cmd.actor, 'admin')
    if (!admin.ok) return admin
    const reauthed = requireReauth(cmd.actor, deps.clock.now())
    if (!reauthed.ok) return reauthed
    const photo = await deps.repo.findCaption(cmd.photoId)
    if (!photo) return err({ kind: 'not_found' })
    if (cmd.highlight !== null && !(photo.caption ?? '').includes(cmd.highlight)) {
      return err({ kind: 'conflict', reason: 'not_in_caption' })
    }
    await deps.repo.setQuestHighlight(cmd.photoId, cmd.highlight)
    await deps.repo.audit(
      cmd.actor.id,
      cmd.highlight === null ? 'photo.quest_highlight.clear' : 'photo.quest_highlight.set',
      cmd.photoId,
    )
    return ok(undefined)
  }
