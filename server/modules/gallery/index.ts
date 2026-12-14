// gallery module (03-architecture.md § Modules): reading the captures — grids now, then the photo page, search, home
// and sitemap. Depends on catalog (and social later) through their index.ts only.
export { browseGrid, GRID_PAGE, type GalleryRepository, type GridCapture } from './application/grid'
export { authorCaptures, followingFeed, myLikedCaptures } from './application/author'
export { viewPhoto, type GalleryPhotos, type PhotoRow } from './application/photo'
export { RELATED_SIZE, relatedPhotos, type GalleryRelated, type RelatedSection } from './application/related'
export { HOME_LATEST, viewHome, type GalleryHome, type HomeSettings } from './application/home'
export { SEARCH_SORTS, searchPhotos, type SearchSort } from './application/search'
export { publishSitemap, readSitemap, type GallerySitemap, type SitemapStore } from './application/sitemap'
export { getLeaderboard, recomputeLeaderboard, type LeaderboardRepository } from './application/leaderboard'
export { drizzleGalleryRepository } from './infrastructure/drizzle-gallery-repository'
export { drizzleLeaderboardRepository } from './infrastructure/drizzle-leaderboard-repository'
export { objectSitemapStore } from './infrastructure/object-sitemap-store'
export { orThrow } from './interface/gallery-http'
export {
  setQuestHighlight,
  type QuestHighlightError,
  type QuestHighlightRepository,
} from './application/quest-highlight'
export { drizzleQuestHighlightRepository } from './infrastructure/drizzle-quest-highlight-repository'
export { orThrowQuestHighlight } from './interface/gallery-http'
