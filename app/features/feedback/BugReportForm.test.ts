import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { setResponseStatus, type H3Event } from 'h3'
import { beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h, onMounted } from 'vue'
import { aMe } from '../../../tests/builders/accounts'
import { axeViolations } from '../../../tests/axe'
import { BUG_REPORT_CATEGORIES, VISITOR_BUG_CATEGORY } from '../../../shared/domain/feedback'
import BugReportForm from './BugReportForm.vue'

const TurnstileCheck = defineComponent({
  name: 'TurnstileCheck',
  emits: ['update:modelValue'],
  setup(_, { emit, expose }) {
    onMounted(() => emit('update:modelValue', 'token'))
    expose({ reset: () => {} })
    return () => h('div')
  },
})

let meHandler: (event: H3Event) => unknown = () => aMe()
let statusHandler: (event: H3Event) => unknown = () => ({
  blocked: false,
  allowedCategories: [...BUG_REPORT_CATEGORIES],
  remainingHour: 3,
  hourlyLimit: 3,
})
let submitHandler: (event: H3Event) => unknown = () => ({ reference: 'BR-2611-A1B2' })

registerEndpoint('/api/me', { method: 'GET', handler: (e) => meHandler(e) })
registerEndpoint('/api/bug-reports/status', { method: 'GET', handler: (e) => statusHandler(e) })
registerEndpoint('/api/bug-reports', { method: 'POST', handler: (e) => submitHandler(e) })

describe('BugReportForm (T-54a)', () => {
  beforeEach(() => {
    clearNuxtData('me')
    meHandler = () => aMe()
    statusHandler = () => ({
      blocked: false,
      allowedCategories: [...BUG_REPORT_CATEGORIES],
      remainingHour: 3,
      hourlyLimit: 3,
    })
    submitHandler = () => ({ reference: 'BR-2611-A1B2' })
  })

  it('US-60.2 restricts visitors to cant_sign_in category and shows all 6 categories to verified members', async () => {
    meHandler = (e) => {
      setResponseStatus(e, 401)
      return { error: { code: 'UNAUTHENTICATED', message: 'no', correlationId: 'c' } }
    }
    statusHandler = () => ({
      blocked: false,
      allowedCategories: [VISITOR_BUG_CATEGORY],
      remainingHour: 1,
      hourlyLimit: 1,
    })
    const visitor = await mountSuspended(BugReportForm, { global: { stubs: { TurnstileCheck } } })
    await flushPromises()
    const visitorOptions = visitor.findAll('select option').map((o) => o.attributes('value'))
    expect(visitorOptions).toEqual(['cant_sign_in'])
    expect(await axeViolations(visitor.element)).toEqual([])

    clearNuxtData('me')
    meHandler = () => aMe()
    statusHandler = () => ({
      blocked: false,
      allowedCategories: [...BUG_REPORT_CATEGORIES],
      remainingHour: 3,
      hourlyLimit: 3,
    })
    const member = await mountSuspended(BugReportForm, { global: { stubs: { TurnstileCheck } } })
    await flushPromises()
    const memberOptions = member.findAll('select option').map((o) => o.attributes('value'))
    expect(memberOptions).toEqual([...BUG_REPORT_CATEGORIES])
  })

  it('US-60.1 submits a valid bug report and displays the reference confirmation', async () => {
    let called = false
    submitHandler = () => {
      called = true
      return { reference: 'BR-2611-0042' }
    }
    const wrapper = await mountSuspended(BugReportForm, { global: { stubs: { TurnstileCheck } } })
    await flushPromises()
    await wrapper.get('textarea').setValue('The upload progress bar froze at 99% after picking a screenshot.')
    expect(wrapper.text()).toContain('64 / 5000')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(called).toBe(true)
    expect(wrapper.text()).toContain('Report received, thank you!')
    expect(wrapper.text()).toContain('BR-2611-0042')
  })

  it('US-60.8 shows unavailable notice when the account has 3 spam reports', async () => {
    statusHandler = () => ({
      blocked: true,
      allowedCategories: [...BUG_REPORT_CATEGORIES],
      remainingHour: 3,
      hourlyLimit: 3,
    })
    const wrapper = await mountSuspended(BugReportForm, { global: { stubs: { TurnstileCheck } } })
    await flushPromises()
    expect(wrapper.text()).toContain('Bug reporting is unavailable for this account.')
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('US-60.3 shows rate limit alert with wait minutes on 429 or zero remaining quota', async () => {
    submitHandler = (e) => {
      setResponseStatus(e, 429)
      return {
        error: { code: 'RATE_LIMITED', message: 'limit', details: { retryAfterSeconds: 2280 }, correlationId: 'c' },
      }
    }
    const wrapper = await mountSuspended(BugReportForm, { global: { stubs: { TurnstileCheck } } })
    await flushPromises()
    await wrapper.get('textarea').setValue('Clicking like twice in a row triggers a layout jump on mobile.')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain("You've reached the limit")
    expect(wrapper.text()).toContain('38 minutes')
  })
})
