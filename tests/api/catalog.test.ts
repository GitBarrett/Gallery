import { fetch } from '@nuxt/test-utils/e2e'
import { startTestServer } from './server'
import { like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDb } from '../../server/db/client'
import { tags } from '../../server/db/schema'
import {
  GameVersionsResponse,
  TagSuggestResponse,
  ZoneSuggestResponse,
  ZonesResponse,
} from '../../shared/contracts/catalog'
import { LAUNCH_GAME_VERSIONS } from '../fakes/in-memory-catalog-repository'

// Catalogue reads over HTTP and Postgres (T-20a): game versions (migration 0009), tag suggestions (US-11.1)
// and zone suggestions on the seeded zones (migration 0011, US-11.2).
process.env.NUXT_PUBLIC_SITE_URL = 'http://localhost:3000'
await startTestServer()

const db = createDb(process.env.DATABASE_URL!)
const p = `zt${crypto.randomUUID().slice(0, 6)}` // tags of this run only

beforeAll(async () => {
  await db
    .insert(tags)
    .values([`${p} hurlevent`, `${p} hurlevent nuit`, `${p} orgrimmar`].map((slug) => ({ slug, label: slug })))
})

afterAll(async () => {
  await db.delete(tags).where(like(tags.slug, `${p}%`))
  await db.$client.end()
})

describe('catalogue (API)', () => {
  it('US-11.1 serves the game versions to a visitor, in order, cached at the edge', async () => {
    const response = await fetch('/api/game-versions')
    expect(response.headers.get('cache-control')).toBe('public, max-age=60, stale-while-revalidate=300')
    // The admin catalogue tests may add versions meanwhile (same database): the launch ones, in their order
    const launch = new Set(LAUNCH_GAME_VERSIONS.map((v) => v.slug))
    const { versions } = GameVersionsResponse.parse(await response.json())
    expect(versions.filter((v) => launch.has(v.slug))).toEqual(LAUNCH_GAME_VERSIONS)
  })

  it('T-57o serves the zones of Kalimdor and the Eastern Kingdoms to a visitor, cached at the edge', async () => {
    const response = await fetch('/api/zones')
    expect(response.headers.get('cache-control')).toBe('public, max-age=60, stale-while-revalidate=300')
    const { zones } = ZonesResponse.parse(await response.json())
    expect(zones).toContainEqual({ slug: 'feralas', nameEn: 'Feralas', nameFr: 'Féralas', continent: 'kalimdor' })
    expect(zones.filter((z) => z.continent === 'kalimdor').length).toBeGreaterThanOrEqual(21)
    expect(zones.filter((z) => z.continent === 'eastern-kingdoms').length).toBeGreaterThanOrEqual(25)
  })

  it('US-11.1 suggests the existing tags of what is typed, normalised', async () => {
    const response = await fetch(`/api/tags/suggest?q=${encodeURIComponent(`${p.toUpperCase()} HURL`)}`)
    expect(TagSuggestResponse.parse(await response.json())).toEqual({
      tags: [`${p} hurlevent`, `${p} hurlevent nuit`],
    })
  })

  it('US-11.1 refuses a missing or too long query with 400', async () => {
    expect((await fetch('/api/tags/suggest')).status).toBe(400)
    expect((await fetch(`/api/tags/suggest?q=${'a'.repeat(101)}`)).status).toBe(400)
  })
  it('US-11.2 suggests Stormwind City / Hurlevent for "Hurl", "Stormw" and "SW"', async () => {
    for (const q of ['Hurl', 'Stormw', 'SW']) {
      const response = await fetch(`/api/zones/suggest?q=${q}`)
      expect(response.headers.get('cache-control')).toBe('public, max-age=60, stale-while-revalidate=300')
      const { zones } = ZoneSuggestResponse.parse(await response.json())
      expect(zones).toContainEqual({ slug: 'stormwind', nameEn: 'Stormwind City', nameFr: 'Hurlevent' })
    }
  })

  it('US-62.4 gives each suggested zone its EN and FR names, for the language of the visitor', async () => {
    const { zones } = ZoneSuggestResponse.parse(await (await fetch('/api/zones/suggest?q=forgefer')).json())
    expect(zones[0]).toEqual({ slug: 'ironforge', nameEn: 'Ironforge', nameFr: 'Forgefer' })
  })

  it('US-11.2 refuses a missing or too long zone query with 400', async () => {
    expect((await fetch('/api/zones/suggest')).status).toBe(400)
    expect((await fetch(`/api/zones/suggest?q=${'a'.repeat(101)}`)).status).toBe(400)
  })
})
