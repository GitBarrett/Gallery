import { expect, it } from 'vitest'
import { edgeCacheKey } from './edge-cache'

it('T-57ac keys an image by its path only: a query string cannot bypass the edge cache', () => {
  const key = (url: string) => edgeCacheKey(new URL(url))
  expect(key('https://legendaryshots.cc/img/0193/800?a=1')).toBe(key('https://legendaryshots.cc/img/0193/800'))
  expect(key('https://legendaryshots.cc/img/0193/800')).toBe('https://legendaryshots.cc/img/0193/800')
})
