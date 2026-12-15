import { flushPromises } from '@vue/test-utils'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import SecretTerminal from './SecretTerminal.vue'

// A fake quest: the real words and titles live only in the admin, never in the repository
const FAKE_QUEST = {
  slug: 'test-quest',
  titleEn: 'Test quest',
  titleFr: 'Quête test',
  introEn: 'Begin with [[alpha]], then go.',
  introFr: 'Commence par [[alpha]].',
}

function useQuest(quest: typeof FAKE_QUEST | null) {
  clearNuxtData('secrets:active') // the active quest is cached per app: each test starts from none
  registerEndpoint('/api/settings/public', () => ({
    qualityThresholds: { uncommon: 3, rare: 15, epic: 50, legendary: 150 },
    features: {
      contests: false,
      follows: false,
      collections: false,
      leaderboard: false,
      ads: false,
      donations: false,
      readonly: false,
      inviteOnly: false,
      secrets: true,
    },
  }))
  registerEndpoint('/api/secrets/active', () => ({ quest }))
  registerEndpoint('/api/me', () => ({
    id: '0193a000-0000-7000-8000-0000000000u1',
    username: 'Thrall',
    role: 'member',
  }))
}

describe('SecretTerminal (US-81.1, US-81.4, US-81.5)', () => {
  it('submits answers, displays server clues and sign-in prompt, and toggles Hall of Seekers', async () => {
    useQuest(FAKE_QUEST)
    const attemptSpy = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({
      ok: true,
      clueEn: 'Seek the second place.',
      clueFr: 'Cherche le second lieu.',
      signInToKeepProgress: false,
      completed: true,
    })
    const hallSpy = vi.fn(() => ({
      titleEn: 'Test quest',
      titleFr: 'Quête test',
      seekers: [{ username: 'Thrall', completedAt: '2026-12-07T12:00:00.000Z' }],
    }))
    const withdrawSpy = vi.fn(() => ({ ok: true }))

    registerEndpoint('/api/secrets/test-quest/attempt', { method: 'POST', handler: attemptSpy })
    registerEndpoint('/api/secrets/test-quest/hall', () => hallSpy())
    registerEndpoint('/api/secrets/test-quest/hall', { method: 'DELETE', handler: withdrawSpy })

    const wrapper = await mountSuspended(SecretTerminal, { props: { open: true } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Test quest'))

    await wrapper.get('.prompt-input').setValue('wrong')
    await wrapper.get('.prompt-form').trigger('submit')
    await vi.waitFor(() => {
      expect(attemptSpy).toHaveBeenCalledTimes(1)
      expect(wrapper.get('.output').text()).toContain('Nothing happens')
    })

    await wrapper.get('.prompt-input').setValue('fake-answer')
    await wrapper.get('.prompt-form').trigger('submit')
    await vi.waitFor(() => {
      expect(attemptSpy).toHaveBeenCalledTimes(2)
      expect(wrapper.get('.output').text()).toContain('Seek the second place.')
      expect(wrapper.get('.output').text()).toContain('Quest complete!')
    })

    await wrapper.find('.head-actions button').trigger('click')
    await vi.waitFor(() => {
      expect(hallSpy).toHaveBeenCalledTimes(1)
      expect(wrapper.get('.hall').text()).toContain('Thrall')
    })

    await wrapper.get('.withdraw').trigger('click')
    await vi.waitFor(() => {
      expect(withdrawSpy).toHaveBeenCalledTimes(1)
      expect(wrapper.get('.output').text()).toContain('Removed from the Hall')
    })
  })

  it('US-81.8 opens on the title and the intro of the active quest, its [[words]] in the quest style', async () => {
    useQuest(FAKE_QUEST)
    const wrapper = await mountSuspended(SecretTerminal, { props: { open: true } })
    await flushPromises()
    await vi.waitFor(() => {
      expect(wrapper.get('.intro-title').text()).toContain('Test quest')
      expect(wrapper.get('.intro-text').text()).toContain('Begin with')
      expect(wrapper.findComponent({ name: 'UiQuestWord' }).text()).toContain('alpha')
    })
  })

  it('US-81.10 with no quest active, the terminal says so instead of a 404 message', async () => {
    useQuest(null)
    const attemptSpy = vi.fn()
    registerEndpoint('/api/secrets/test-quest/attempt', { method: 'POST', handler: attemptSpy })

    const wrapper = await mountSuspended(SecretTerminal, { props: { open: true } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('No quest is active'))
    await wrapper.get('input').setValue('anything')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('No quest is active right now. Come back later, seeker.')
    expect(wrapper.text()).not.toContain('does not exist')
    expect(attemptSpy).not.toHaveBeenCalled()
  })

  it('US-81.3 after too many attempts, the terminal says how long to wait (retry-after)', async () => {
    useQuest(FAKE_QUEST)
    registerEndpoint('/api/secrets/test-quest/attempt', {
      method: 'POST',
      handler: () =>
        new Response(
          JSON.stringify({
            error: { code: 'RATE_LIMITED', message: 'x', correlationId: 'c', details: { retryAfterSeconds: 120 } },
          }),
          { status: 429, headers: { 'content-type': 'application/json' } },
        ),
    })

    const wrapper = await mountSuspended(SecretTerminal, { props: { open: true } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Test quest'))
    await wrapper.get('.prompt-input').setValue('fake-answer')
    await wrapper.get('.prompt-form').trigger('submit')
    await vi.waitFor(() => {
      expect(wrapper.get('.output').text()).toContain('Try again in 2 min.')
    })
  })
})
