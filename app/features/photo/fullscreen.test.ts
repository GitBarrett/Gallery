import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import { axeViolations } from '../../../tests/axe'
import PhotoFullscreen from './PhotoFullscreen.vue'

const ID = '0193a000-0000-7000-8000-0000000000a1'

describe('PhotoFullscreen', () => {
  it('T-57v shows the capture in full screen from its button, with the largest variant, and any click closes it', async () => {
    const viewer = await mountSuspended(PhotoFullscreen, {
      attachTo: document.body,
      props: { photoId: ID, alt: 'Nagrand at dawn', width: 1920, height: 1080 },
    })
    const dialog = viewer.get('dialog')
    expect(dialog.attributes('open')).toBeUndefined()
    await viewer.get('button[aria-label="Full screen"]').trigger('click')
    expect(dialog.attributes('open')).toBeDefined()
    expect(dialog.get('img').attributes('srcset')).toContain(`/img/${ID}/2400 2400w`)
    expect(dialog.get('img').attributes('sizes')).toBe('100vw')
    expect(await axeViolations(viewer.element)).toEqual([])
    await dialog.get('button[aria-label="Close full screen"]').trigger('click')
    expect(dialog.attributes('open')).toBeUndefined()
    viewer.vm.open()
    await dialog.get('img').trigger('click')
    expect(dialog.attributes('open')).toBeUndefined()
    viewer.unmount()
  })
})
