import { expect, it } from 'vitest'
import { routePattern } from './analytics.client'

const of = (path: string) => routePattern({ matched: [{ path }] } as never)

it('US-72.1 T-57af a page view carries the route pattern, never a username, capture id or query', () => {
  expect(of('/fr/u/:username()')).toBe('/fr/u/[username]')
  expect(of('/p/:id()')).toBe('/p/[id]')
  expect(of('/search')).toBe('/search')
  expect(of('/:slug(.*)*')).toBe('/[slug]')
  expect(routePattern({ matched: [] } as never)).toBe('/')
})
