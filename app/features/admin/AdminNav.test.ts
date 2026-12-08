import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import AdminNav from './AdminNav.vue'

describe('AdminNav', () => {
  it('renders all admin links for admins and hides admin-only links for moderators', async () => {
    let role: 'admin' | 'moderator' = 'admin'
    registerEndpoint('/api/me', () => ({ id: 'u-1', username: 'Staff', role }))

    const adminWrapper = await mountSuspended(AdminNav)
    expect(adminWrapper.findAll('.nav-link')).toHaveLength(9)
    expect(adminWrapper.text()).toContain('Site settings')
    expect(adminWrapper.text()).toContain('Secret quests')

    role = 'moderator'
    clearNuxtData('me')
    const modWrapper = await mountSuspended(AdminNav)
    expect(modWrapper.findAll('.nav-link')).toHaveLength(2)
    expect(modWrapper.text()).not.toContain('Site settings')
  })
})
