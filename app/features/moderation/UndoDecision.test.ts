// US-52.6: email appeal — a capture found from its address, its scores, the undo of its removal with a reason.
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { readBody, setResponseStatus, type H3Event } from 'h3'
import { beforeEach, describe, expect, it } from 'vitest'
import UndoDecision from './UndoDecision.vue'

const ID = '0193a000-0000-7000-8000-0000000000a1'
const capture = {
  targetType: 'photo',
  targetId: ID,
  status: 'rejected',
  author: 'Ash_Barrett',
  photoId: ID,
  text: 'Dawn on the Plains',
  since: '2026-12-01T10:00:00.000Z',
  scores: { nudity: 0.91 },
  reports: [],
  links: [],
}
let undone: unknown[] = []
let undoHandler: (event: H3Event) => unknown

registerEndpoint(`/api/admin/moderation/photos/${ID}`, () => capture)
registerEndpoint('/api/admin/moderation/undo', { method: 'POST', handler: (event) => undoHandler(event) })

async function found() {
  const wrapper = await mountSuspended(UndoDecision)
  await wrapper.get('input').setValue(`https://legendaryshots.cc/p/${ID}`)
  await wrapper.get('form[role="search"]').trigger('submit')
  await flushPromises()
  return wrapper
}

describe('UndoDecision', () => {
  beforeEach(() => {
    undone = []
    undoHandler = async (event) => {
      undone.push(await readBody(event))
      setResponseStatus(event, 204)
      return null
    }
  })

  it('US-52.6 finds the capture from its address, shows its raw scores, undoes its removal with a reason', async () => {
    const wrapper = await found()
    expect(wrapper.text()).toContain('Dawn on the Plains · Ash_Barrett · Removed')
    expect(wrapper.text()).toContain('nudity0.91')
    await wrapper.get('select').setValue('other')
    await wrapper.get('textarea').setValue('Appeal accepted: a statue, not a person.')
    await wrapper.findAll('form')[1]!.trigger('submit')
    await flushPromises()
    expect(undone).toEqual([{ photoId: ID, rule: 'other', reason: 'Appeal accepted: a statue, not a person.' }])
    expect(wrapper.get('[role="status"]').text()).toContain('the capture is published again')
  })

  it('US-52.6 says when it is too late: the files left trash/ after 30 days', async () => {
    undoHandler = (event) => {
      setResponseStatus(event, 409)
      return { error: { code: 'CONFLICT', message: 'x', details: { reason: 'trash_purged' }, correlationId: 'c' } }
    }
    const wrapper = await found()
    await wrapper.get('select').setValue('other')
    await wrapper.get('textarea').setValue('Appeal accepted after review.')
    await wrapper.findAll('form')[1]!.trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('deleted after 30 days')
  })

  it('US-52.6 an address without a capture identifier finds nothing', async () => {
    const wrapper = await mountSuspended(UndoDecision)
    await wrapper.get('input').setValue('https://legendaryshots.cc/u/Ash')
    await wrapper.get('form[role="search"]').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toBe('No capture at this address.')
  })
})
