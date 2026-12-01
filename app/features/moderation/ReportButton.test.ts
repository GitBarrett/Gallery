import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { setResponseStatus, type H3Event } from 'h3'
import { beforeEach, describe, expect, it } from 'vitest'
import { aMe } from '../../../tests/builders/accounts'
import ReportButton from './ReportButton.vue'

let reportHandler: (event: H3Event) => unknown

registerEndpoint('/api/reports', { method: 'POST', handler: (e) => reportHandler(e) })

describe('ReportButton (T-50)', () => {
  beforeEach(() => {
    useNuxtData('me').data.value = aMe() // loaded by the layout
    reportHandler = (e) => {
      setResponseStatus(e, 204)
      return null
    }
  })

  it('US-51.5 US-51.6 invites visitors to sign in, and rights holders without an account to the legal notice address', async () => {
    useNuxtData('me').data.value = null
    const wrapper = await mountSuspended(ReportButton, {
      props: { targetType: 'photo', targetId: '0193a000-0000-7000-8000-0000000000a1' },
    })
    await wrapper.get('button').trigger('click')
    expect(wrapper.text()).toContain('Sign in to report this content')
    expect(wrapper.find('a[href="/legal"]').exists()).toBe(true)
  })

  it('US-51.1 submits a report and confirms it', async () => {
    let called = false
    reportHandler = (e) => {
      called = true
      setResponseStatus(e, 204)
      return null
    }
    const wrapper = await mountSuspended(ReportButton, {
      props: { targetType: 'photo', targetId: '0193a000-0000-7000-8000-0000000000a1' },
    })
    await wrapper.get('button').trigger('click')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(called).toBe(true)
    expect(wrapper.text()).toContain('Report recorded.')
  })

  it('US-51.1 hides the button on own content', async () => {
    const wrapper = await mountSuspended(ReportButton, {
      props: { targetType: 'photo', targetId: '0193a000-0000-7000-8000-0000000000a1', own: true },
    })
    expect(wrapper.find('button').exists()).toBe(false)
  })
})
