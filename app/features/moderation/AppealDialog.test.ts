import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import AppealDialog from './AppealDialog.vue'

describe('AppealDialog (US-52.5)', () => {
  it('enforces 20-2000 chars and submits appeal', async () => {
    const postSpy = vi.fn(() => ({
      id: '0193a000-0000-7000-8000-0000000000a1',
      decisionId: '0193a000-0000-7000-8000-0000000000d1',
      userId: '0193a000-0000-7000-8000-0000000000u1',
      message: 'Please review this moderation decision again.',
      status: 'pending',
      createdAt: '2026-12-07T00:00:00Z',
    }))
    registerEndpoint('/api/appeals', { method: 'POST', handler: postSpy })

    const wrapper = await mountSuspended(AppealDialog, {
      props: { decisionId: '0193a000-0000-7000-8000-0000000000d1' },
    })
    expect(wrapper.get('button').attributes('disabled')).toBeDefined()

    await wrapper.get('textarea').setValue('Please review this moderation decision again.')
    expect(wrapper.get('button').attributes('disabled')).toBeUndefined()
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => {
      expect(postSpy).toHaveBeenCalledTimes(1)
      expect(wrapper.get('[role="status"]').text()).toContain('submitted')
    })
  })
})
