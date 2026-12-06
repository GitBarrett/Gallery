import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { axeViolations } from '../../../tests/axe'
import { ApiError } from '~/services/api'
import UploadForm from './UploadForm.vue'

const send = vi.fn()
const inspect = vi.fn()
vi.mock('./useUpload', () => ({
  inspectFile: (file: File) => inspect(file),
  useUpload: () => ({ progress: ref(0), send }),
}))

registerEndpoint('/api/game-versions', () => ({
  versions: [{ slug: 'wow-forever', nameEn: 'WoW Forever', nameFr: 'WoW Forever' }],
}))
registerEndpoint('/api/zones/suggest', () => ({
  zones: [{ slug: 'stormwind', nameEn: 'Stormwind City', nameFr: 'Hurlevent' }],
}))
registerEndpoint('/api/tags/suggest', () => ({ tags: ['night'] }))
registerEndpoint('/api/zones', () => ({
  zones: [
    { slug: 'feralas', nameEn: 'Feralas', nameFr: 'Féralas', continent: 'kalimdor' },
    { slug: 'stormwind', nameEn: 'Stormwind City', nameFr: 'Hurlevent', continent: 'eastern-kingdoms' },
  ],
}))

let faction: string | null = null
registerEndpoint('/api/me/account', () => ({
  email: null,
  hasPassword: false,
  providers: [],
  notificationPrefs: {},
  faction,
}))

const file = new File([new Uint8Array(10)], 'dusk.jpg', { type: 'image/jpeg' })
const chosen = { ok: true, value: { file, width: 3840, height: 2160, preview: 'blob:dusk' } }

async function mounted() {
  const wrapper = await mountSuspended(UploadForm)
  await vi.waitFor(() => expect(wrapper.findAll('#upload-version option')).toHaveLength(2))
  return wrapper
}

// The field of a label, as a member finds it
const field = (wrapper: Awaited<ReturnType<typeof mounted>>, label: string) =>
  wrapper.get(
    '#' +
      wrapper
        .findAll('label')
        .find((l) => l.text().startsWith(label))!
        .attributes('for'),
  )

/** `zone`: typed under « Other zone »; `continent` and `slug`: chosen in the two lists. */
async function fill(wrapper: Awaited<ReturnType<typeof mounted>>, zone = '', chosen?: [string, string]) {
  const input = wrapper.get<HTMLInputElement>('input[type="file"]')
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
  await vi.waitFor(() => expect(wrapper.text()).toContain('dusk.jpg'))
  await field(wrapper, 'Title').setValue('Dusk over Elwynn')
  await wrapper.get('#upload-version').setValue('wow-forever')
  if (chosen) {
    await field(wrapper, 'Continent').setValue(chosen[0])
    await field(wrapper, 'Zone').setValue(chosen[1])
  }
  if (zone) {
    await field(wrapper, 'Continent').setValue('other')
    await field(wrapper, 'Zone name').setValue(zone)
    await new Promise((resolve) => setTimeout(resolve, 300)) // suggestions after the pause
  }
  await wrapper.get('input[type="checkbox"]').setValue(true)
}

beforeEach(() => {
  send.mockReset()
  inspect.mockReset().mockResolvedValue(chosen)
})

describe('UploadForm', () => {
  it('US-10.10 a conversion that ran out of memory says to convert on a computer, the form still usable', async () => {
    inspect.mockResolvedValue({ ok: false, error: 'memory' })
    const wrapper = await mounted()
    const input = wrapper.get<HTMLInputElement>('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toContain('Convert this file on a computer'))
    expect(input.attributes('disabled')).toBeUndefined() // another file can be chosen
  })

  it('US-10.9 tells the format a file was converted to, and warns only for the JPEG', async () => {
    const converted = (encoding: string) => ({ ok: true, value: { ...chosen.value, converted: encoding } })
    inspect.mockResolvedValueOnce(converted('webp')).mockResolvedValueOnce(converted('jpeg'))
    const wrapper = await mounted()
    const input = wrapper.get<HTMLInputElement>('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await vi.waitFor(() => expect(wrapper.text()).toContain('converted to lossless WebP'))
    expect(wrapper.text()).not.toContain('loses a little detail')
    await input.trigger('change')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Converted to JPEG (quality 95)'))
    expect(wrapper.get('[role="alert"]').text()).toContain('loses a little detail')
  })

  it('US-10.2 refuses a file out of the rules in the browser, with its reason', async () => {
    inspect.mockResolvedValue({ ok: false, error: 'dimensions' })
    const wrapper = await mounted()
    const input = wrapper.get<HTMLInputElement>('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toContain('between 640 and 7680 px'))
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
  })

  it('US-10.1 US-11.1 US-11.3 sends the file with its details, a zone out of the list as a free zone', async () => {
    send.mockResolvedValue('0193a000-0000-7000-8000-0000000000aa')
    const wrapper = await mounted()
    await fill(wrapper, 'Hidden Glade')
    const tag = wrapper.get('input[placeholder="Add a tag"]')
    await tag.setValue('Nuit Étoilée')
    await tag.trigger('keydown', { key: 'Enter' })
    expect(wrapper.text()).toContain('#nuit etoilee')
    expect(wrapper.text()).toContain('✓ 3840 × 2160, within 640–7680 px')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.find('[role="status"]').exists()).toBe(true))
    expect(send).toHaveBeenCalledWith(chosen.value, {
      title: 'Dusk over Elwynn',
      gameVersion: 'wow-forever',
      zoneCustom: 'Hidden Glade',
      tags: ['nuit etoilee'],
    })
    expect(wrapper.get('[role="status"]').text()).toContain('Quest accepted.')
    expect(await axeViolations(wrapper.element)).toEqual([])
  })

  it('US-11.2 sends the zone of the dictionary when its name is chosen, in English or French', async () => {
    send.mockResolvedValue('0193a000-0000-7000-8000-0000000000aa')
    const wrapper = await mounted()
    await fill(wrapper, 'Hurlevent')
    expect(wrapper.findAll('datalist option').map((o) => o.attributes('value'))).toContain('Stormwind City')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(send).toHaveBeenCalled())
    expect(send.mock.calls[0]![1]).toMatchObject({ zone: 'stormwind' })
    expect(send.mock.calls[0]![1].zoneCustom).toBeUndefined()
  })

  it('T-57o chooses the zone in the lists of its continent, by name in the language of the visitor', async () => {
    send.mockResolvedValue('0193a000-0000-7000-8000-0000000000aa')
    const wrapper = await mounted()
    await vi.waitFor(() => expect(field(wrapper, 'Continent').findAll('option')).toHaveLength(4))
    await field(wrapper, 'Continent').setValue('kalimdor')
    expect(
      field(wrapper, 'Zone')
        .findAll('option')
        .map((o) => o.text()),
    ).toEqual(['Choose a zone', 'Feralas'])
    await fill(wrapper, '', ['eastern-kingdoms', 'stormwind'])
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(send).toHaveBeenCalled())
    expect(send.mock.calls[0]![1]).toMatchObject({ zone: 'stormwind' })
    expect(send.mock.calls[0]![1].zoneCustom).toBeUndefined()
  })

  it('T-57p starts on the continent of the faction and its first zone, Eastern Kingdoms without one', async () => {
    const value = (wrapper: Awaited<ReturnType<typeof mounted>>, label: string) =>
      (field(wrapper, label).element as HTMLSelectElement).value
    faction = 'horde'
    const horde = await mounted()
    await vi.waitFor(() => expect(value(horde, 'Continent')).toBe('kalimdor'))
    expect(value(horde, 'Zone')).toBe('feralas')
    faction = null
    useState('listed-zones').value = []
    const none = await mounted()
    await vi.waitFor(() => expect(value(none, 'Continent')).toBe('eastern-kingdoms'))
    expect(value(none, 'Zone')).toBe('stormwind')
  })

  it('T-57o gives the graphics quality with a slider, sent as « n/10 », none by default', async () => {
    send.mockResolvedValue('0193a000-0000-7000-8000-0000000000aa')
    const wrapper = await mounted()
    await fill(wrapper)
    expect(wrapper.get('output').text()).toBe('Not given')
    await field(wrapper, 'Graphics quality').setValue('7')
    expect(wrapper.get('output').text()).toBe('7 / 10')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(send).toHaveBeenCalled())
    expect(send.mock.calls[0]![1]).toMatchObject({ graphicsSettings: '7/10' })
  })

  it('preselects the first game version of the catalogue', async () => {
    const wrapper = await mounted()
    await vi.waitFor(() =>
      expect((wrapper.get('#upload-version').element as HTMLSelectElement).value).toBe('wow-forever'),
    )
  })

  it('links the community rules of the consent to the terms, in a new tab', async () => {
    const wrapper = await mounted()
    const link = wrapper.get('.consent a')
    expect(link.text()).toBe('community rules')
    expect(link.attributes()).toMatchObject({ href: '/terms', target: '_blank' })
  })

  it('US-13.1 sends the focal point touched on the image; US-13.2 none by default', async () => {
    send.mockResolvedValue('0193a000-0000-7000-8000-0000000000aa')
    const wrapper = await mounted()
    await fill(wrapper)
    const frame = wrapper.get('.frame')
    frame.element.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100 }) as DOMRect
    await frame.trigger('click', { clientX: 50, clientY: 25 })
    expect(wrapper.get('.preview .thumbnail').attributes('style')).toContain('object-position: 25% 25%') // live preview
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(send).toHaveBeenCalled())
    expect(send.mock.calls[0]![1]).toMatchObject({ focalX: 0.25, focalY: 0.25 })
  })

  it('US-10.5 tells when the next upload is possible after the 20th of the day', async () => {
    send.mockRejectedValue(new ApiError('RATE_LIMITED', 429, 'c', { retryAfterSeconds: 3600 }))
    const wrapper = await mounted()
    await fill(wrapper)
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toContain('20 uploads for today'))
  })

  it('US-11.5 shows the field the server refused, an insult in the title', async () => {
    send.mockRejectedValue(new ApiError('VALIDATION_FAILED', 400, 'c', { field: 'title', reason: 'insult' }))
    const wrapper = await mounted()
    await fill(wrapper)
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper.text()).toContain('a word that is not allowed'))
    expect(field(wrapper, 'Title').attributes('aria-invalid')).toBe('true')
  })

  it('US-11.1 refuses a tag out of the rules and an 11th one, and removes a tag', async () => {
    const wrapper = await mounted()
    const tag = wrapper.get('input[placeholder="Add a tag"]')
    await tag.setValue('#night')
    await tag.trigger('keydown', { key: 'Enter' })
    expect(wrapper.text()).toContain('Letters, digits, spaces and hyphens only.')
    for (let i = 0; i < 11; i++) {
      await tag.setValue(`tag ${i}`)
      await tag.trigger('keydown', { key: ',' })
    }
    expect(wrapper.findAll('.chip')).toHaveLength(10)
    expect(wrapper.text()).toContain('Up to 10 tags.')
    await wrapper.get('button[aria-label="Remove the tag tag 0"]').trigger('click')
    expect(wrapper.findAll('.chip')).toHaveLength(9)
  })

  it('US-10.11 takes a file dropped on the file box', async () => {
    const wrapper = await mounted()
    await wrapper.get('.file').trigger('dragover')
    expect(wrapper.get('.file').classes()).toContain('dragging')
    await wrapper.get('.file').trigger('drop', { dataTransfer: { files: [file] } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('dusk.jpg'))
    expect(inspect).toHaveBeenCalledWith(file)
    expect(wrapper.get('.file').classes()).not.toContain('dragging')
  })

  it('US-10.11 takes an image pasted on the page, and leaves a pasted text alone', async () => {
    await mounted()
    const paste = (files: File[]) => {
      const event = new Event('paste', { cancelable: true })
      Object.defineProperty(event, 'clipboardData', { value: { files } })
      document.dispatchEvent(event)
      return event
    }
    expect(paste([]).defaultPrevented).toBe(false) // text: the field gets it
    expect(inspect).not.toHaveBeenCalled()
    const pasted = new File([new Uint8Array(10)], 'image.png', { type: 'image/png' })
    expect(paste([pasted]).defaultPrevented).toBe(true)
    await vi.waitFor(() => expect(inspect).toHaveBeenCalledWith(pasted))
  })
})
