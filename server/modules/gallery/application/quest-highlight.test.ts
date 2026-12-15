import { describe, expect, it, vi } from 'vitest'
import type { Actor } from '../../identity'
import { setQuestHighlight, type QuestHighlightRepository } from './quest-highlight'

const NOW = new Date('2026-12-14T12:00:00Z')
const clock = { now: () => NOW }

const actor = (over: Partial<{ role: string; mfaVerified: boolean; reauthAt: Date | null }> = {}) =>
  ({
    id: 'admin-1',
    role: 'admin',
    mfaVerified: true,
    reauthAt: NOW,
    status: 'active',
    emailVerified: true,
    ...over,
  }) as unknown as Actor

function makeRepo(caption: string | null = 'Sample caption with a word.') {
  const repo: QuestHighlightRepository = {
    findCaption: vi.fn(async () => ({ caption })),
    setQuestHighlight: vi.fn(async () => {}),
    audit: vi.fn(async () => {}),
  }
  return repo
}

describe('quest highlight (US-81.9, T-74c)', () => {
  it('US-81.9 an admin with MFA and a recent reauthentication marks a word of the caption, and it is audited', async () => {
    const repo = makeRepo()
    const result = await setQuestHighlight({ repo, clock })({ actor: actor(), photoId: 'p-1', highlight: 'word' })
    expect(result).toEqual({ ok: true, value: undefined })
    expect(repo.setQuestHighlight).toHaveBeenCalledWith('p-1', 'word')
    expect(repo.audit).toHaveBeenCalledWith('admin-1', 'photo.quest_highlight.set', 'p-1')
  })

  it('US-81.9 the word is never written to the audit trail, only the capture', async () => {
    const repo = makeRepo()
    await setQuestHighlight({ repo, clock })({ actor: actor(), photoId: 'p-1', highlight: 'word' })
    expect(JSON.stringify(vi.mocked(repo.audit).mock.calls)).not.toContain('word')
  })

  it('US-81.9 refuses a moderator, a session without MFA and a session without a recent reauthentication', async () => {
    const repo = makeRepo()
    const run = (a: Actor) => setQuestHighlight({ repo, clock })({ actor: a, photoId: 'p-1', highlight: 'word' })
    expect(await run(actor({ role: 'moderator' }))).toEqual({ ok: false, error: { kind: 'forbidden', reason: 'role' } })
    expect(await run(actor({ mfaVerified: false }))).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'mfa_required' },
    })
    expect(await run(actor({ reauthAt: null }))).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'reauth_required' },
    })
    expect(repo.setQuestHighlight).not.toHaveBeenCalled()
  })

  it('US-81.9 refuses a word that is not in the caption', async () => {
    const repo = makeRepo()
    const result = await setQuestHighlight({ repo, clock })({ actor: actor(), photoId: 'p-1', highlight: 'missing' })
    expect(result).toEqual({ ok: false, error: { kind: 'conflict', reason: 'not_in_caption' } })
    expect(repo.setQuestHighlight).not.toHaveBeenCalled()
  })

  it('US-81.9 clears the highlight with null, and reports a capture that does not exist', async () => {
    const repo = makeRepo()
    await setQuestHighlight({ repo, clock })({ actor: actor(), photoId: 'p-1', highlight: null })
    expect(repo.setQuestHighlight).toHaveBeenCalledWith('p-1', null)
    expect(repo.audit).toHaveBeenCalledWith('admin-1', 'photo.quest_highlight.clear', 'p-1')

    const missing = makeRepo()
    vi.mocked(missing.findCaption).mockResolvedValueOnce(null)
    expect(
      await setQuestHighlight({ repo: missing, clock })({ actor: actor(), photoId: 'p-x', highlight: 'word' }),
    ).toEqual({ ok: false, error: { kind: 'not_found' } })
  })
})
