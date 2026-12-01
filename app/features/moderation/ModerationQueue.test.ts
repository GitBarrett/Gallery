// US-52.1, US-52.2: the moderation queue — items with their reports and scores, a reasoned decision per item.
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { readBody, setResponseStatus, type H3Event } from 'h3'
import { beforeEach, describe, expect, it } from 'vitest'
import type { QueueItem } from '~~/shared/contracts/moderation'
import ModerationQueue from './ModerationQueue.vue'

const PHOTO = '0193a000-0000-7000-8000-0000000000a1'
const COMMENT = '0193a000-0000-7000-8000-0000000000c1'
const PROFILE = '0193a000-0000-7000-8000-0000000000d1'
const items: QueueItem[] = [
  {
    targetType: 'photo',
    targetId: PHOTO,
    status: 'hidden',
    author: 'Ash_Barrett',
    photoId: PHOTO,
    text: 'Dawn on the Plains',
    since: '2026-12-01T10:00:00.000Z',
    scores: { nudity: 0.12 },
    reports: [{ reason: 'nudity', comment: 'Not for kids', eligible: true, createdAt: '2026-12-01T10:00:00.000Z' }],
    links: [],
  },
  {
    targetType: 'comment',
    targetId: COMMENT,
    status: 'visible',
    author: 'Jaina',
    photoId: PHOTO,
    text: 'My address is…',
    since: '2026-12-01T11:00:00.000Z',
    scores: null,
    reports: [{ reason: 'personal_info', comment: null, eligible: false, createdAt: '2026-12-01T11:00:00.000Z' }],
    links: [],
  },
]
items.push({
  targetType: 'profile',
  targetId: PROFILE,
  status: 'active',
  author: 'Thrall',
  photoId: null,
  text: null,
  since: '2026-12-01T12:00:00.000Z',
  scores: null,
  reports: [{ reason: 'hate', comment: 'Insulting channel', eligible: true, createdAt: '2026-12-01T12:00:00.000Z' }],
  links: [{ platform: 'twitch', handle: 'Insults_tv' }],
})
let decided: unknown[] = []
let removed: unknown[] = []
let sanctioned: unknown[] = []
let decideHandler: (event: H3Event) => unknown

registerEndpoint('/api/admin/moderation/queue', () => ({ items }))
registerEndpoint('/api/admin/moderation/remove-link', {
  method: 'POST',
  handler: async (event) => {
    removed.push(await readBody(event))
    setResponseStatus(event, 204)
    return null
  },
})
registerEndpoint('/api/admin/moderation/sanctions', {
  method: 'POST',
  handler: async (event) => {
    sanctioned.push(await readBody(event))
    setResponseStatus(event, 204)
    return null
  },
})
registerEndpoint('/api/admin/moderation/decisions', { method: 'POST', handler: (event) => decideHandler(event) })

describe('ModerationQueue', () => {
  beforeEach(() => {
    decided = []
    removed = []
    sanctioned = []
    decideHandler = async (event) => {
      decided.push(await readBody(event))
      setResponseStatus(event, 204)
      return null
    }
  })

  it('US-52.1 lists the items oldest first with the preview, the scores and the reports', async () => {
    const wrapper = await mountSuspended(ModerationQueue)
    await flushPromises()
    const cards = wrapper.findAll('article')
    expect(cards.map((c) => c.get('h2').text())).toEqual([
      'Capture · Ash_Barrett',
      'Comment · Jaina',
      'Profile · Thrall',
    ])
    expect(cards[0]!.get('img').attributes('src')).toBe(`/img/${PHOTO}/1200?preview=1`)
    expect(cards[0]!.text()).toContain('nudity0.12')
    expect(cards[0]!.text()).toContain('Nudity « Not for kids »')
    expect(cards[1]!.text()).toContain('does not count for hiding')
    expect(cards[1]!.findAll('input[type="radio"]').map((r) => r.attributes('value'))).toEqual(['published', 'hidden'])
  })

  it('US-52.2 sends the decision with its rule and reason, then takes the item out of the queue', async () => {
    const wrapper = await mountSuspended(ModerationQueue)
    await flushPromises()
    const card = wrapper.findAll('article')[1]!
    await card.get('input[value="hidden"]').setValue(true)
    await card.get('select').setValue('personal_info')
    await card.get('textarea').setValue('Shows a private address.')
    await card.get('form').trigger('submit')
    await flushPromises()
    expect(decided).toEqual([
      {
        targetType: 'comment',
        targetId: COMMENT,
        decision: 'hidden',
        rule: 'personal_info',
        reason: 'Shows a private address.',
      },
    ])
    expect(wrapper.findAll('article')).toHaveLength(2)
    expect(wrapper.get('[role="status"]').text()).toBe('Decision applied: Hide.')
  })

  it('US-52.2 explains that a removed capture comes back through the undo only', async () => {
    decideHandler = (event) => {
      setResponseStatus(event, 409)
      return { error: { code: 'CONFLICT', message: 'x', details: { reason: 'undo_required' }, correlationId: 'c' } }
    }
    const wrapper = await mountSuspended(ModerationQueue)
    await flushPromises()
    const card = wrapper.findAll('article')[0]!
    await card.get('input[value="published"]').setValue(true)
    await card.get('select').setValue('other')
    await card.get('textarea').setValue('Nothing against the rules.')
    await card.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('it comes back through the undo')
    expect(wrapper.findAll('article')).toHaveLength(3)
  })

  it('US-82.6 removes an abusive link of a reported profile; the profile stays, its reports still to decide', async () => {
    const wrapper = await mountSuspended(ModerationQueue)
    await flushPromises()
    const card = wrapper.findAll('article')[2]!
    expect(card.findAll('input[type="radio"]').map((r) => r.attributes('value'))).toEqual([
      'dismissed',
      'warning',
      'suspension',
      'link:twitch',
    ])
    expect(card.text()).toContain('Remove the Twitch link (Insults_tv)')
    await card.get('input[value="link:twitch"]').setValue(true)
    await card.get('select').setValue('hate')
    await card.get('textarea').setValue('Links to an insulting channel.')
    await card.get('form').trigger('submit')
    await flushPromises()
    expect(removed).toEqual([
      { userId: PROFILE, platform: 'twitch', rule: 'hate', reason: 'Links to an insulting channel.' },
    ])
    expect(wrapper.findAll('article')).toHaveLength(3)
    expect(wrapper.findAll('article')[2]!.text()).not.toContain('Twitch')
    expect(wrapper.get('[role="status"]').text()).toContain('Twitch link removed')
  })

  it('US-53.1 suspends a reported profile for a number of days, then it leaves the queue', async () => {
    const wrapper = await mountSuspended(ModerationQueue)
    await flushPromises()
    const card = wrapper.findAll('article')[2]!
    await card.get('input[value="suspension"]').setValue(true)
    await card.get('input[type="number"]').setValue(7)
    await card.get('select').setValue('hate')
    await card.get('textarea').setValue('Insults in every comment.')
    await card.get('form').trigger('submit')
    await flushPromises()
    expect(sanctioned).toEqual([
      { type: 'suspension', userId: PROFILE, days: 7, rule: 'hate', reason: 'Insults in every comment.' },
    ])
    expect(wrapper.findAll('article')).toHaveLength(2)
    expect(wrapper.get('[role="status"]').text()).toBe('Thrall suspended for 7 days, told why.')
  })
})
