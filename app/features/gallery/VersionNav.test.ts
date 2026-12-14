import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import VersionNav from './VersionNav.vue'

const versions = [
  { slug: 'wow-forever', nameEn: 'WoW Forever', nameFr: 'WoW Forever' },
  { slug: 'retail', nameEn: 'Retail', nameFr: 'Retail' },
]

const links = async (current?: string | null) => {
  const nav = await mountSuspended(VersionNav, { props: { versions, current } })
  return nav
    .findAll('a')
    .map((a) => ({ text: a.text(), href: a.attributes('href'), current: a.attributes('aria-current') }))
}

describe('VersionNav', () => {
  it('US-24.2 the home marks Forever as the default selection', async () => {
    const forever = (await links('wow-forever')).find((l) => l.href === '/v/wow-forever')
    expect(forever?.current).toBe('page')
  })

  it('US-20.5 puts « All versions » first, to Explore, marked on Explore', async () => {
    expect(await links(null)).toEqual([
      { text: 'All versions', href: '/explore', current: 'page' },
      { text: 'WoW Forever', href: '/v/wow-forever', current: undefined },
      { text: 'Retail', href: '/v/retail', current: undefined },
    ])
  })

  it('US-20.5 marks the version of its page only, and nothing on the home', async () => {
    expect((await links('retail')).map((l) => l.current)).toEqual([undefined, undefined, 'page'])
    expect((await links()).map((l) => l.current)).toEqual([undefined, undefined, undefined])
  })
})
