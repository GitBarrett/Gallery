import { flushPromises } from '@vue/test-utils'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import SecretTerminal from './SecretTerminal.vue'

describe('SecretTerminal (US-81.1, US-81.4, US-81.5)', () => {
  it('submits answers, displays server clues and sign-in prompt, and toggles Hall of Seekers', async () => {
    registerEndpoint('/api/me', () => ({
      id: '0193a000-0000-7000-8000-0000000000u1',
      username: 'Thrall',
      role: 'member',
    }))
    const attemptSpy = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({
      ok: true,
      clueEn: 'Seek Zephras Isle.',
      clueFr: 'Cherche Zephras Isle.',
      signInToKeepProgress: false,
      completed: true,
    })
    const hallSpy = vi.fn(() => ({
      titleEn: 'The Lost Shot',
      titleFr: 'La Capture Perdue',
      seekers: [{ username: 'Thrall', completedAt: '2026-12-07T12:00:00.000Z' }],
    }))
    const withdrawSpy = vi.fn(() => ({ ok: true }))

    registerEndpoint('/api/secrets/the-lost-shot/attempt', { method: 'POST', handler: attemptSpy })
    registerEndpoint('/api/secrets/the-lost-shot/hall', () => hallSpy())
    registerEndpoint('/api/secrets/the-lost-shot/hall', { method: 'DELETE', handler: withdrawSpy })

    const wrapper = await mountSuspended(SecretTerminal, { props: { open: true } })

    await wrapper.get('.prompt-input').setValue('wrong')
    await wrapper.get('.prompt-form').trigger('submit')
    await vi.waitFor(() => {
      expect(attemptSpy).toHaveBeenCalledTimes(1)
      expect(wrapper.get('.output').text()).toContain('Nothing stirs')
    })

    await wrapper.get('.prompt-input').setValue('mrglglgl')
    await wrapper.get('.prompt-form').trigger('submit')
    await vi.waitFor(() => {
      expect(attemptSpy).toHaveBeenCalledTimes(2)
      expect(wrapper.get('.output').text()).toContain('Seek Zephras Isle.')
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

  it('US-81.1 with no quest active, the terminal says so instead of a 404 message', async () => {
    registerEndpoint('/api/me', () => ({
      id: '0193a000-0000-7000-8000-0000000000u1',
      username: 'Thrall',
      role: 'member',
    }))
    registerEndpoint('/api/secrets/the-lost-shot/attempt', {
      method: 'POST',
      handler: () =>
        new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'x', correlationId: 'c' } }), {
          status: 404,
          headers: { 'content-type': 'application/json' },
        }),
    })

    const wrapper = await mountSuspended(SecretTerminal, { props: { open: true } })
    await wrapper.get('input').setValue('anything')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('No quest is active right now')
    expect(wrapper.text()).not.toContain('does not exist')
  })
})
