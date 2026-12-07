import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { readBody } from 'h3'
import { describe, expect, it, vi } from 'vitest'
import AddToCollection from './AddToCollection.vue'

const photoId = '0193a000-0000-7000-8000-0000000000c1'
const colId = '0193a000-0000-7000-8000-0000000000d1'

describe('AddToCollection', () => {
  it('US-34.1 adds a capture to an existing collection and can create a new one', async () => {
    registerEndpoint('/api/collections', () => ({
      items: [
        {
          id: colId,
          name: 'Favorite Sunsets',
          description: null,
          isPublic: true,
          photoCount: 2,
          coverPhotoId: null,
          createdAt: '2026-12-01T10:00:00.000Z',
        },
      ],
    }))
    const addSpy = vi.fn(async (event) => {
      expect(await readBody(event)).toEqual({ photoId })
      return { ok: true }
    })
    registerEndpoint(`/api/collections/${colId}/photos`, { method: 'POST', handler: addSpy })

    const wrapper = await mountSuspended(AddToCollection, { props: { photoId } })
    HTMLDialogElement.prototype.showModal = vi.fn()
    await wrapper.get('.save-collection > button').trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Favorite Sunsets'))

    await wrapper.get('.item button').trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Saved to Favorite Sunsets'))
    expect(addSpy).toHaveBeenCalledTimes(1)
  })
})
