// US-55.1, US-55.4, US-55.5: accounts of the administration — search, role, TOTP reset, reauthentication then retry.
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { readBody, setResponseStatus, type H3Event } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import StaffAccounts from './StaffAccounts.vue'

const ASH = { id: '0193a000-0000-7000-8000-0000000000a1', username: 'Ash_Barrett', role: 'moderator', status: 'active' }
const ME = '0193a000-0000-7000-8000-0000000000b2'

let reauthed = false
let roleCalls: unknown[] = []
let roleHandler: (event: H3Event) => unknown

const BANNED = { id: '0193a000-0000-7000-8000-0000000000c3', username: 'Gruul', role: 'user', status: 'banned' }
const lifted: unknown[] = []
registerEndpoint('/api/admin/users', () => ({ items: [ASH, BANNED] }))
registerEndpoint('/api/admin/moderation/ban/lift', {
  method: 'POST',
  handler: async (event) => {
    lifted.push(await readBody(event))
    setResponseStatus(event, 204)
    return null
  },
})
registerEndpoint(`/api/admin/users/${ASH.id}/role`, { method: 'PATCH', handler: (event) => roleHandler(event) })
registerEndpoint(`/api/admin/users/${ASH.id}/mfa-reset`, {
  method: 'POST',
  handler: (event) => {
    setResponseStatus(event, 204)
    return null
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

async function found(admin = true) {
  const wrapper = await mountSuspended(StaffAccounts, { props: { myId: ME, admin } })
  await wrapper.get('input').setValue('ash')
  await wrapper.get('form[role="search"]').trigger('submit')
  await flushPromises()
  return wrapper
}

describe('StaffAccounts', () => {
  beforeEach(() => {
    reauthed = false
    roleCalls = []
    roleHandler = async (event) => {
      const body = await readBody<{ role: string }>(event)
      roleCalls.push(body)
      return reauthed ? { ...ASH, role: body.role } : refuse(403, 'FORBIDDEN', 'reauth_required')(event)
    }
  })

  it('US-55.1 US-55.4 changes a role after the reauthentication, then runs the change again', async () => {
    const wrapper = await found()
    expect(wrapper.text()).toContain('Ash_Barrett')
    await wrapper.get('select').setValue('user')
    await flushPromises()
    expect(roleCalls).toEqual([{ role: 'user' }])
    // the dialog opens once the refusal has come back
    await vi.waitFor(() => expect(wrapper.findComponent({ name: 'ReauthDialog' }).props('open')).toBe(true))

    await wrapper.get('dialog input').setValue('123456')
    await wrapper.get('dialog form').trigger('submit')
    await flushPromises()
    expect(reauthed).toBe(true)
    await vi.waitFor(() => expect(roleCalls).toEqual([{ role: 'user' }, { role: 'user' }]))
    await flushPromises()
    expect(wrapper.get('[role="status"]').text()).toBe('Ash_Barrett is now Member.')
  })

  it('US-55.3 explains why the last admin cannot be demoted and shows the role again', async () => {
    roleHandler = refuse(409, 'CONFLICT', 'last_admin')
    const wrapper = await found()
    await wrapper.get('select').setValue('user')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('The last admin cannot be demoted')
    expect((wrapper.get('select').element as HTMLSelectElement).value).toBe('moderator')
  })

  it('US-55.5 resets the TOTP of a staff member', async () => {
    reauthed = true
    const wrapper = await found()
    const reset = wrapper.findAll('button').find((b) => b.text() === 'Reset two-factor')!
    await reset.trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="status"]').text()).toContain('Two-factor authentication of Ash_Barrett reset')
  })

  it('US-55 a moderator only reads the roles', async () => {
    const wrapper = await found(false)
    expect(wrapper.find('select').exists()).toBe(false)
    expect(wrapper.text()).toContain('Moderator')
    expect(wrapper.findAll('button').some((b) => b.text() === 'Reset two-factor')).toBe(false)
  })

  it('US-53.4 an admin lifts a ban with a reason; the account shows active', async () => {
    reauthed = true
    const wrapper = await found()
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Lift the ban')!
      .trigger('click')
    await wrapper.get('form.lift input').setValue('Appeal accepted by email.')
    await wrapper.get('form.lift').trigger('submit')
    await flushPromises()
    expect(lifted).toEqual([{ userId: BANNED.id, reason: 'Appeal accepted by email.' }])
    expect(wrapper.get('[role="status"]').text()).toBe('Ban of Gruul lifted.')
    expect(wrapper.findAll('button').some((b) => b.text() === 'Lift the ban')).toBe(false)
  })
})
