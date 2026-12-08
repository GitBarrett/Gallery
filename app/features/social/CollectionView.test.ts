import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import { aCapture } from '../../../tests/builders/captures'
import CollectionView from './CollectionView.vue'

const colId = '0193a000-0000-7000-8000-0000000000d2'

describe('CollectionView', () => {
  it('US-34.1 shows the collection metadata and its captures', async () => {
    registerEndpoint(`/api/collections/${colId}`, () => ({
      id: colId,
      name: 'Pandaria Dawn',
      description: 'Misty mornings',
      isPublic: true,
      owner: { username: 'Kaelys' },
      items: [aCapture({ title: 'Jade Forest' })],
      nextCursor: null,
    }))

    const wrapper = await mountSuspended(CollectionView, { props: { collectionId: colId } })
    expect(wrapper.get('h1').text()).toBe('Pandaria Dawn')
    expect(wrapper.text()).toContain('Misty mornings')
    expect(wrapper.text()).toContain('Public')
    expect(wrapper.text()).toContain('Jade Forest')
  })
})
