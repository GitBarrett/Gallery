import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { readBody, setResponseStatus } from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axeViolations } from '../../../tests/axe'
import { aMe } from '../../../tests/builders/accounts'
import PhotoComments from './PhotoComments.vue'

const ID = '0193a000-0000-7000-8000-0000000000f1'
const XSS = '<img src=x onerror="window.hacked=1"> **bold** https://example.com'
const at = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
const comment = (id: string, username: string, body: string, minutes = 1) => ({
  id: `0193a000-0000-7000-8000-${id.padStart(12, '0')}`,
  parentId: null as string | null,
  deleted: false,
  replies: [] as unknown[],
  body,
  author: { username, avatarUrl: null, quality: username === 'Brook' ? 'legendary' : 'poor' } as {
    username: string
    avatarUrl: null
    quality: string
  } | null,
  createdAt: at(minutes),
  editedAt: null,
  likes: 0,
  liked: false,
})

let me: ReturnType<typeof aMe> | null = aMe({ username: 'Ash' })
let items = [comment('1', 'Ash', 'Mine'), comment('2', 'Brook', XSS, 30)]
registerEndpoint('/api/me', (event) => {
  if (me) return me
  setResponseStatus(event, 401)
  return { error: { code: 'UNAUTHENTICATED', message: 'x', correlationId: 'c' } }
})
registerEndpoint(`/api/photos/${ID}/comments`, async (event) => {
  if (event.method === 'GET') return { items, nextCursor: null }
  const { body, parentId } = await readBody(event)
  if (body.includes('connard')) {
    setResponseStatus(event, 400)
    const details = { field: 'body', reason: 'insult' }
    return { error: { code: 'VALIDATION_FAILED', message: 'x', details, correlationId: 'c' } }
  }
  setResponseStatus(event, 201)
  return { ...comment('9', 'Ash', body.trim(), 0), parentId: parentId ?? null }
})
registerEndpoint(`/api/comments/${comment('1', '', '').id}`, async (event) => {
  if (event.method === 'DELETE') return null
  const { body } = await readBody(event)
  return { id: comment('1', '', '').id, body, editedAt: new Date().toISOString() }
})
registerEndpoint(`/api/comments/${comment('2', '', '').id}/like`, (event) =>
  event.method === 'PUT' ? { liked: true, likes: 3 } : { liked: false, likes: 2 },
)
afterEach(() => {
  clearNuxtData()
  me = aMe({ username: 'Ash' })
  items = [comment('1', 'Ash', 'Mine'), comment('2', 'Brook', XSS, 30)]
})

const mount = (author = 'Kaelys') =>
  mountSuspended(PhotoComments, { props: { photoId: ID, total: 2, author }, route: `/p/${ID}` })

describe('PhotoComments', () => {
  it('US-31.1 shows the comments as plain text: no HTML, no Markdown, no link', async () => {
    const section = await mount()
    expect(section.get('h2').text()).toBe('Comments') // US-70.6: no counter under 10
    const bodies = section.findAll('.body')
    expect(bodies[1]!.text()).toBe(XSS)
    expect(section.find('.body img').exists()).toBe(false)
    expect(section.findAll('.body a')).toHaveLength(0)
    expect((window as { hacked?: number }).hacked).toBeUndefined()
    expect(await axeViolations(section.element)).toEqual([])
  })

  it('US-31.1 Q122 shows each comment as a card, its author in the colour of their best capture', async () => {
    const section = await mount()
    const [mine, brook] = section.findAll('article.comment')
    expect(mine!.attributes('style')).toContain('--tier: var(--quality-poor)')
    expect(brook!.attributes('style')).toContain('--tier: var(--quality-legendary)')
    expect(brook!.get('a.author').text()).toBe('Brook')
    expect(section.get('.compose .avatar').text()).toBe('A') // the member's own avatar beside the form
  })

  it('US-31.1 US-31.2 posts a comment at the top, and tells why an insult is blocked', async () => {
    const section = await mount()
    await section.get('textarea').setValue('Lovely light')
    await section.get('form').trigger('submit')
    await vi.waitFor(() => expect(section.findAll('.body')[0]!.text()).toBe('Lovely light'))
    expect(section.findAll('article')).toHaveLength(3)
    expect((section.get('textarea').element as HTMLTextAreaElement).value).toBe('')
    await section.get('textarea').setValue('What a connard')
    await section.get('form').trigger('submit')
    await vi.waitFor(() =>
      expect(section.get('[role="alert"]').text()).toBe(
        "This comment contains a word we don't allow. Please rephrase it.",
      ),
    )
  })

  it('US-31.3 US-31.4 lets its author edit a recent comment and delete it; nothing on the comments of others', async () => {
    const section = await mount()
    const [mine, other] = section.findAll('article')
    expect(other!.findAll('button').map((b) => b.text())).toEqual(['Like this comment', 'Reply', 'Report'])
    await mine!
      .findAll('button')
      .find((b) => b.text() === 'Edit')!
      .trigger('click')
    await section.get('article textarea').setValue('Mine, better')
    await section.get('article form').trigger('submit')
    await vi.waitFor(() => expect(section.findAll('.body')[0]!.text()).toBe('Mine, better'))
    expect(section.findAll('article')[0]!.text()).toContain('edited')
    await section
      .findAll('article')[0]!
      .findAll('button')
      .find((b) => b.text() === 'Delete')!
      .trigger('click')
    await vi.waitFor(() => expect(section.findAll('article')).toHaveLength(1))
    expect(section.findAll('article')).toHaveLength(1)
  })

  it('US-31.4 lets the author of the capture delete any comment under it', async () => {
    me = aMe({ username: 'Kaelys' })
    const section = await mount('kaelys')
    const buttons = section
      .findAll('article')[1]!
      .findAll('button')
      .map((b) => b.text())
    expect(buttons).toEqual(['Like this comment', 'Reply', 'Delete', 'Report'])
  })

  it('US-70.6 counts the comments from 10 on', async () => {
    items = Array.from({ length: 12 }, (_, n) => comment(String(n + 10), 'Brook', `Comment ${n}`))
    const section = await mountSuspended(PhotoComments, {
      props: { photoId: ID, total: 12, author: 'Kaelys' },
      route: `/p/${ID}`,
    })
    expect(section.get('h2').text()).toBe('Comments · 12')
  })

  it('US-31.6 US-08.1 invites to be the first; a visitor to sign in, an unverified member to verify', async () => {
    items = []
    me = null
    const visitor = await mount()
    expect(visitor.text()).toContain('Be the first to comment')
    expect(visitor.find('textarea').exists()).toBe(false)
    expect(visitor.get('a').attributes('href')).toBe(`/signin?redirect=/p/${ID}`)
    clearNuxtData()
    me = aMe({ username: 'Ash', emailVerified: false })
    const unverified = await mount()
    expect(unverified.find('textarea').exists()).toBe(false)
    expect(unverified.text()).toContain('Verify your email to comment.')
  })

  it('US-31.7 likes the comment of another member, its counter beside; never one own', async () => {
    items = [comment('1', 'Ash', 'Mine'), { ...comment('2', 'Brook', 'Nice'), likes: 2 }]
    const section = await mount()
    const [mine, other] = section.findAll('article').map((a) => a.get('button.like'))
    expect(mine!.attributes('disabled')).toBeDefined()
    expect(other!.text()).toBe('Like this comment2')
    expect(other!.attributes('aria-pressed')).toBe('false')
    await other!.trigger('click')
    await vi.waitFor(() => expect(section.findAll('button.like')[1]!.attributes('aria-pressed')).toBe('true'))
    expect(section.findAll('button.like')[1]!.text()).toBe('Like this comment3')
    expect(await axeViolations(section.element)).toEqual([])
  })

  it('US-31.8 shows each thread with its replies; a reply to a reply starts with its author, joins the thread', async () => {
    const root = comment('2', 'Brook', 'Root', 30)
    items = [{ ...root, replies: [{ ...comment('3', 'Kaelys', 'First', 20), parentId: root.id }] }]
    const section = await mount()
    expect(section.findAll('.thread')).toHaveLength(1)
    expect(section.get('.thread .replies').text()).toContain('First')
    const reply = section
      .findAll('.replies article')[0]!
      .findAll('button')
      .find((b) => b.text() === 'Reply')!
    await reply.trigger('click')
    const box = section.get('form.replies textarea')
    expect((box.element as HTMLTextAreaElement).value).toBe('@Kaelys ')
    await box.setValue('@Kaelys agreed')
    await section.get('form.replies').trigger('submit')
    await vi.waitFor(() => expect(section.findAll('.replies article')).toHaveLength(2))
    expect(section.findAll('.replies .body').map((b) => b.text())).toEqual(['First', '@Kaelys agreed'])
    expect(section.find('form.replies').exists()).toBe(false)
    expect(await axeViolations(section.element)).toEqual([])
  })

  it('US-31.8 shows a deleted root kept for its replies as [deleted], without actions', async () => {
    const root = { ...comment('2', '', '', 30), deleted: true, author: null }
    items = [{ ...root, replies: [{ ...comment('3', 'Kaelys', 'Still here', 20), parentId: root.id }] }]
    const section = await mount()
    const [deleted] = section.findAll('article')
    expect(deleted!.text()).toBe('[deleted]')
    expect(deleted!.findAll('button')).toHaveLength(0)
  })
})
