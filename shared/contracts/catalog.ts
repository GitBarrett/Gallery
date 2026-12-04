import { z } from './zod'

/** GET /api/game-versions: versions not archived, in display order, names in both languages (02 § Galerie). */
export const GameVersionsResponse = z.strictObject({
  versions: z.array(z.strictObject({ slug: z.string(), nameEn: z.string(), nameFr: z.string() })),
})
export type GameVersionsResponse = z.infer<typeof GameVersionsResponse>

/** GET /api/tags/suggest?q=: what the member typed (US-11.1). */
export const TagSuggestQuery = z.strictObject({ q: z.string().max(100) })

/** Up to 10 existing tags, normalised, alphabetical. */
export const TagSuggestResponse = z.strictObject({ tags: z.array(z.string()) })
export type TagSuggestResponse = z.infer<typeof TagSuggestResponse>

/** GET /api/zones/suggest?q=: what the member typed in the Zone field (US-11.2). */
export const ZoneSuggestQuery = z.strictObject({ q: z.string().max(100) })

/** Up to 10 zones of the dictionary, closest first, names in both languages (US-62.4). */
export const ZoneSuggestResponse = z.strictObject({
  zones: z.array(z.strictObject({ slug: z.string(), nameEn: z.string(), nameFr: z.string() })),
})
export type ZoneSuggestResponse = z.infer<typeof ZoneSuggestResponse>

/** GET /api/zones: the zones of the Zone field's two lists (T-57o), by English name. */
export const ZonesResponse = z.strictObject({
  zones: z.array(
    z.strictObject({
      slug: z.string(),
      nameEn: z.string(),
      nameFr: z.string(),
      continent: z.enum(['kalimdor', 'eastern-kingdoms']),
    }),
  ),
})
export type ZonesResponse = z.infer<typeof ZonesResponse>

export const AdminGameVersionsResponse = z.strictObject({
  versions: z.array(
    z.strictObject({
      slug: z.string(),
      nameEn: z.string(),
      nameFr: z.string(),
      position: z.number().int(),
      archived: z.boolean(),
    }),
  ),
})
export type AdminGameVersionsResponse = z.infer<typeof AdminGameVersionsResponse>

export const GameVersionParams = z.strictObject({
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(40),
})

export const CreateGameVersionBody = z.strictObject({
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(40),
  nameEn: z.string().trim().min(1).max(80),
  nameFr: z.string().trim().min(1).max(80),
  position: z.number().int().min(0).max(999),
})
export type CreateGameVersionBody = z.infer<typeof CreateGameVersionBody>

export const UpdateGameVersionBody = z.strictObject({
  nameEn: z.string().trim().min(1).max(80).optional(),
  nameFr: z.string().trim().min(1).max(80).optional(),
  position: z.number().int().min(0).max(999).optional(),
  archived: z.boolean().optional(),
})
export type UpdateGameVersionBody = z.infer<typeof UpdateGameVersionBody>

export const CustomZonesResponse = z.strictObject({
  zones: z.array(z.strictObject({ zoneCustom: z.string(), count: z.number().int() })),
})
export type CustomZonesResponse = z.infer<typeof CustomZonesResponse>

export const MergeZoneBody = z.strictObject({
  zoneCustom: z.string().trim().min(1).max(120),
  targetSlug: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(80),
})
export type MergeZoneBody = z.infer<typeof MergeZoneBody>

export const CreateZoneBody = z.strictObject({
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(80),
  nameEn: z.string().trim().min(1).max(100),
  nameFr: z.string().trim().min(1).max(100),
  fromCustom: z.string().trim().min(1).max(120).optional(),
})
export type CreateZoneBody = z.infer<typeof CreateZoneBody>
