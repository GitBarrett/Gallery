// US-56.2, US-55.4: site settings — readable labels; a refusal for want of a recent reauthentication opens the dialog, then saves again.
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { readBody, setResponseStatus, type H3Event } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AdminSettings from './AdminSettings.vue'

const settings: Record<string, unknown> = {
  'quality.thresholds': { uncommon: 3, rare: 15, epic: 50, legendary: 150 },
  'features.achievements': false,
  'features.secrets': true,
}

let reauthed = false
const patches: unknown[] = []
let patchHandler: (event: H3Event) => unknown

registerEndpoint('/api/admin/settings', () => ({ settings }))
registerEndpoint('/api/admin/settings', { method: 'PATCH', handler: (event) => patchHandler(event) })
registerEndpoint('/api/auth/reauth', {
  method: 'POST',
  handler: (event) => {
    reauthed = true
    setResponseStatus(event, 204)
    return null
  },
})

const refuse = (event: H3Event) => {
  setResponseStatus(event, 403)
  return {
    error: { code: 'FORBIDDEN', message: 'Forbidden', details: { reason: 'reauth_required' }, correlationId: 'c' },
  }
}

beforeEach(() => {
  reauthed = false
  patches.length = 0
  patchHandler = async (event) => {
    const body = await readBody<{ key: string; value: unknown }>(event)
    patches.push(body)
    if (!reauthed) return refuse(event)
    settings[body.key] = body.value
    setResponseStatus(event, 204)
    return null
  }
})

describe('AdminSettings (US-56)', () => {
  it('US-56.2 renders feature flags as toggle switches and saves immediately on click', async () => {
    const wrapper = await mountSuspended(AdminSettings)
    const switches = wrapper.findAll('button[role="switch"]')
    expect(switches).toHaveLength(2)
    expect(switches[0]!.attributes('aria-checked')).toBe('false')
    expect(switches[1]!.attributes('aria-checked')).toBe('true')

    reauthed = true
    await switches[0]!.trigger('click')
    await vi.waitFor(() => {
      expect(wrapper.get('[role="status"]').text()).toBeTruthy()
    })
    expect(settings['features.achievements']).toBe(true)
  })

  it('US-56.2 shows no technical key next to a flag or a setting', async () => {
    const wrapper = await mountSuspended(AdminSettings)
    expect(wrapper.text()).not.toContain('features.')
    expect(wrapper.text()).not.toContain('quality.thresholds')
    expect(wrapper.text()).toContain('Quality tiers')
  })

  it('US-55.4 US-56.2 asks for a reauthentication when the change is refused for want of it, then saves again', async () => {
    const wrapper = await mountSuspended(AdminSettings)
    await wrapper.get('button[role="switch"]').trigger('click')
    await flushPromises()
    // the dialog opens once the refusal has come back
    await vi.waitFor(() => expect(wrapper.findComponent({ name: 'ReauthDialog' }).props('open')).toBe(true))

    await wrapper.get('dialog input').setValue('123456')
    await wrapper.get('dialog form').trigger('submit')
    await flushPromises()
    expect(reauthed).toBe(true)
    // the same change is sent again after the reauthentication
    await vi.waitFor(() => expect(patches).toHaveLength(2))
    expect(patches[1]).toEqual(patches[0])
    await vi.waitFor(() => expect(wrapper.get('[role="status"]').text()).toBeTruthy())
  })
})
