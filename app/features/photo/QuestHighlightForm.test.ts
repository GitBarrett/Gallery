// US-81.9: an admin picks the caption word shown as a quest word; a reauthentication is asked for, then the save runs again.
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { readBody, setResponseStatus, type H3Event } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import QuestHighlightForm from './QuestHighlightForm.vue'

const PHOTO = '0193a000-0000-7000-8000-0000000000c1'
let reauthed = false
let bodies: unknown[] = []
let handler: (event: H3Event) => unknown

registerEndpoint(`/api/admin/photos/${PHOTO}/quest-highlight`, {
  method: 'POST',
  handler: async (event) => {
    bodies.push(await readBody(event))
    return handler(event)
  },
})
registerEndpoint('/api/auth/reauth', {
  method: 'POST',
  handler: (event) => {
    reauthed = true
    setResponseStatus(event, 204)
    return null
  },
})

const refuse = (status: number, code: string, reason: string) => (event: H3Event) => {
  setResponseStatus(event, status)
  return { error: { code, message: code, details: { reason }, correlationId: 'c' } }
}

const mountForm = () => mountSuspended(QuestHighlightForm, { props: { photoId: PHOTO, questHighlight: null } })

describe('QuestHighlightForm', () => {
  beforeEach(() => {
    reauthed = false
    bodies = []
    handler = () => ({ ok: true })
  })

  it('US-81.9 saves the trimmed word and reports it', async () => {
    const wrapper = await mountForm()
    await wrapper.get('input').setValue('  Sample  ')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Quest word saved.'))
    expect(bodies).toEqual([{ highlight: 'Sample' }])
    expect(wrapper.emitted('saved')).toHaveLength(1)
  })

  it('US-81.9 refuses a word that is not in the caption', async () => {
    handler = refuse(409, 'CONFLICT', 'not_in_caption')
    const wrapper = await mountForm()
    await wrapper.get('input').setValue('Other')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.text()).toContain('The quest word must appear in the caption.'))
    expect(wrapper.emitted('saved')).toBeUndefined()
  })

  it('US-81.9 asks for the reauthentication, then saves again', async () => {
    handler = (event) => (reauthed ? { ok: true } : refuse(403, 'FORBIDDEN', 'reauth_required')(event))
    const wrapper = await mountForm()
    await wrapper.get('input').setValue('Sample')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.findComponent({ name: 'ReauthDialog' }).props('open')).toBe(true))
    expect(wrapper.emitted('saved')).toBeUndefined()

    await wrapper.get('dialog input').setValue('123456')
    await wrapper.get('dialog form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.emitted('saved')).toHaveLength(1))
    expect(bodies).toEqual([{ highlight: 'Sample' }, { highlight: 'Sample' }])
  })
})
