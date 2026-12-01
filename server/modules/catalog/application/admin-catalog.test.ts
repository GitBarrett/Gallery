import { describe, expect, it } from 'vitest'
import {
  createGameVersion,
  createZone,
  deleteGameVersion,
  listAllGameVersions,
  listCustomZones,
  mergeCustomZone,
  updateGameVersion,
  type AdminCatalogRepository,
} from './admin-catalog'

function makeFakeRepo() {
  const versions = [
    { slug: 'classic', nameEn: 'Classic', nameFr: 'Classique', position: 1, archived: false, photos: 2 },
  ]
  const zones = [{ id: 'z1', slug: 'stormwind', nameEn: 'Stormwind', nameFr: 'Hurlevent', aliases: [] as string[] }]
  const custom = [{ zoneCustom: 'Elwynn', count: 3 }]
  const repo: AdminCatalogRepository = {
    listAllGameVersions: async () => versions.map(({ photos: _, ...v }) => v),
    createGameVersion: async (v) => {
      if (versions.some((x) => x.slug === v.slug)) return false
      versions.push({ ...v, archived: false, photos: 0 })
      return true
    },
    updateGameVersion: async (slug, patch) => {
      const v = versions.find((x) => x.slug === slug)
      if (!v) return false
      Object.assign(v, patch)
      return true
    },
    deleteGameVersion: async (slug) => {
      const idx = versions.findIndex((x) => x.slug === slug)
      if (idx === -1) return 'not_found'
      if (versions[idx]!.photos > 0) return 'has_photos'
      versions.splice(idx, 1)
      return 'deleted'
    },
    listCustomZones: async () => [...custom],
    mergeCustomZone: async (zoneCustom, targetSlug) => {
      const z = zones.find((x) => x.slug === targetSlug)
      if (!z) return false
      z.aliases.push(zoneCustom)
      const i = custom.findIndex((c) => c.zoneCustom === zoneCustom)
      if (i !== -1) custom.splice(i, 1)
      return true
    },
    createZone: async ({ slug, nameEn, nameFr, fromCustom }) => {
      if (zones.some((x) => x.slug === slug)) return false
      zones.push({ id: `z-${slug}`, slug, nameEn, nameFr, aliases: [] })
      if (fromCustom) {
        const i = custom.findIndex((c) => c.zoneCustom === fromCustom)
        if (i !== -1) custom.splice(i, 1)
      }
      return true
    },
  }
  return { repo, versions, zones, custom }
}

const admin = { id: 'a1', role: 'admin' as const, mfaVerified: true }
const mod = { id: 'm1', role: 'moderator' as const, mfaVerified: true }

describe('admin catalog (T-53a)', () => {
  it('US-54.1 US-54.2 creates, updates, archives versions, and refuses deleting a version with captures', async () => {
    const { repo, versions } = makeFakeRepo()
    expect(await listAllGameVersions({ repo })({ actor: mod })).toEqual({
      ok: false,
      error: { kind: 'forbidden', reason: 'role' },
    })
    expect(
      await createGameVersion({ repo })({
        actor: admin,
        slug: 'tbc',
        nameEn: 'Burning Crusade',
        nameFr: 'BC',
        position: 2,
      }),
    ).toEqual({ ok: true, value: undefined })
    expect(await updateGameVersion({ repo })({ actor: admin, slug: 'classic', archived: true })).toEqual({
      ok: true,
      value: undefined,
    })
    expect(versions[0]!.archived).toBe(true)
    expect(await deleteGameVersion({ repo })({ actor: admin, slug: 'classic' })).toEqual({
      ok: false,
      error: { kind: 'conflict', reason: 'has_photos' },
    })
    expect(await deleteGameVersion({ repo })({ actor: admin, slug: 'tbc' })).toEqual({ ok: true, value: undefined })
  })

  it('US-57.1 lists custom zones, merges into an existing zone, or creates a new bilingual zone', async () => {
    const { repo, zones, custom } = makeFakeRepo()
    expect(await listCustomZones({ repo })({ actor: admin })).toEqual({
      ok: true,
      value: [{ zoneCustom: 'Elwynn', count: 3 }],
    })
    expect(await mergeCustomZone({ repo })({ actor: admin, zoneCustom: 'Elwynn', targetSlug: 'stormwind' })).toEqual({
      ok: true,
      value: undefined,
    })
    expect(zones[0]!.aliases).toEqual(['Elwynn'])
    expect(custom).toHaveLength(0)

    expect(await createZone({ repo })({ actor: admin, slug: 'durotar', nameEn: 'Durotar', nameFr: 'Durotar' })).toEqual(
      {
        ok: true,
        value: undefined,
      },
    )
    expect(zones).toHaveLength(2)
  })
})
