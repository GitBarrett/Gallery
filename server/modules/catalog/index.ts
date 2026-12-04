// catalog module (03-architecture.md § Modules): game versions, zones dictionary and tags.
export {
  closestNames,
  ensureTags,
  findZone,
  listGameVersions,
  listZones,
  tagSlugs,
  zoneById,
  zoneByName,
  suggestTags,
  suggestZones,
  CONTINENTS,
  type CatalogRepository,
  type Continent,
  type GameVersion,
  type Zone,
} from './application/catalog'
export {
  createGameVersion,
  createZone,
  deleteGameVersion,
  listAllGameVersions,
  listCustomZones,
  mergeCustomZone,
  updateGameVersion,
  type AdminCatalogRepository,
  type AdminGameVersion,
  type CustomZoneEntry,
} from './application/admin-catalog'
export { drizzleAdminCatalogRepository } from './infrastructure/drizzle-admin-catalog'
export { drizzleCatalogRepository } from './infrastructure/drizzle-catalog-repository'
export { orThrow as catalogOrThrow } from './interface/catalog-http'
