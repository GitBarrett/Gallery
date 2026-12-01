import { err, ok, type Result } from '../../../../shared/domain/result'
import { requireRole, type PolicyDenial } from '../../identity'

type AdminActor = { id: string; role: 'user' | 'moderator' | 'admin'; mfaVerified: boolean }

export type CatalogError = PolicyDenial | { kind: 'conflict'; reason: string }

export interface AdminGameVersion {
  slug: string
  nameEn: string
  nameFr: string
  position: number
  archived: boolean
}

export interface CustomZoneEntry {
  zoneCustom: string
  count: number
}

export interface AdminCatalogRepository {
  listAllGameVersions(): Promise<AdminGameVersion[]>
  createGameVersion(v: { slug: string; nameEn: string; nameFr: string; position: number }): Promise<boolean>
  updateGameVersion(
    slug: string,
    patch: { nameEn?: string; nameFr?: string; position?: number; archived?: boolean },
  ): Promise<boolean>
  deleteGameVersion(slug: string): Promise<'deleted' | 'has_photos' | 'not_found'>
  listCustomZones(): Promise<CustomZoneEntry[]>
  mergeCustomZone(zoneCustom: string, targetSlug: string): Promise<boolean>
  createZone(z: { slug: string; nameEn: string; nameFr: string; fromCustom?: string }): Promise<boolean>
}

type Deps = { repo: AdminCatalogRepository }

export const listAllGameVersions =
  (deps: Deps) =>
  async (cmd: { actor: AdminActor }): Promise<Result<AdminGameVersion[], CatalogError>> => {
    const allowed = requireRole(cmd.actor, 'admin')
    if (!allowed.ok) return allowed
    return ok(await deps.repo.listAllGameVersions())
  }

export const createGameVersion =
  (deps: Deps) =>
  async (cmd: {
    actor: AdminActor
    slug: string
    nameEn: string
    nameFr: string
    position: number
  }): Promise<Result<void, CatalogError>> => {
    const allowed = requireRole(cmd.actor, 'admin')
    if (!allowed.ok) return allowed
    const created = await deps.repo.createGameVersion({
      slug: cmd.slug,
      nameEn: cmd.nameEn,
      nameFr: cmd.nameFr,
      position: cmd.position,
    })
    return created ? ok(undefined) : err({ kind: 'conflict', reason: 'slug_taken' })
  }

export const updateGameVersion =
  (deps: Deps) =>
  async (cmd: {
    actor: AdminActor
    slug: string
    nameEn?: string
    nameFr?: string
    position?: number
    archived?: boolean
  }): Promise<Result<void, CatalogError>> => {
    const allowed = requireRole(cmd.actor, 'admin')
    if (!allowed.ok) return allowed
    const { actor: _, slug, ...patch } = cmd
    return (await deps.repo.updateGameVersion(slug, patch)) ? ok(undefined) : err({ kind: 'not_found' })
  }

export const deleteGameVersion =
  (deps: Deps) =>
  async (cmd: { actor: AdminActor; slug: string }): Promise<Result<void, CatalogError>> => {
    const allowed = requireRole(cmd.actor, 'admin')
    if (!allowed.ok) return allowed
    const res = await deps.repo.deleteGameVersion(cmd.slug)
    if (res === 'not_found') return err({ kind: 'not_found' })
    if (res === 'has_photos') return err({ kind: 'conflict', reason: 'has_photos' })
    return ok(undefined)
  }

export const listCustomZones =
  (deps: Deps) =>
  async (cmd: { actor: AdminActor }): Promise<Result<CustomZoneEntry[], CatalogError>> => {
    const allowed = requireRole(cmd.actor, 'admin')
    if (!allowed.ok) return allowed
    return ok(await deps.repo.listCustomZones())
  }

export const mergeCustomZone =
  (deps: Deps) =>
  async (cmd: { actor: AdminActor; zoneCustom: string; targetSlug: string }): Promise<Result<void, CatalogError>> => {
    const allowed = requireRole(cmd.actor, 'admin')
    if (!allowed.ok) return allowed
    return (await deps.repo.mergeCustomZone(cmd.zoneCustom, cmd.targetSlug))
      ? ok(undefined)
      : err({ kind: 'not_found' })
  }

export const createZone =
  (deps: Deps) =>
  async (cmd: {
    actor: AdminActor
    slug: string
    nameEn: string
    nameFr: string
    fromCustom?: string
  }): Promise<Result<void, CatalogError>> => {
    const allowed = requireRole(cmd.actor, 'admin')
    if (!allowed.ok) return allowed
    const created = await deps.repo.createZone({
      slug: cmd.slug,
      nameEn: cmd.nameEn,
      nameFr: cmd.nameFr,
      fromCustom: cmd.fromCustom,
    })
    return created ? ok(undefined) : err({ kind: 'conflict', reason: 'slug_taken' })
  }
