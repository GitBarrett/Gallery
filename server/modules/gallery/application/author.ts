import type { QualityThresholds } from '../../../../shared/domain/quality'
import { err, ok, type Result } from '../../../../shared/domain/result'
import { decodeCursor } from '../domain/cursor'
import {
  cursorAfter,
  GRID_PAGE,
  toGridCapture,
  type GalleryError,
  type GalleryRepository,
  type GridCapture,
} from './grid'

type PagedDeps = { repo: GalleryRepository; thresholds: () => Promise<QualityThresholds> }
type PageQuery = { cursor?: string; limit?: number }

async function pagedRecentGrid(
  deps: PagedDeps,
  filter: { authorUsername?: string; likedByUserId?: string; followedByUserId?: string },
  query: PageQuery,
): Promise<Result<{ items: GridCapture[]; nextCursor: string | null }, GalleryError>> {
  const after = query.cursor ? decodeCursor('recent', query.cursor) : undefined
  if (after === null) return err({ kind: 'invalid', field: 'cursor', reason: 'unknown' })
  const thresholds = await deps.thresholds()
  const limit = query.limit ?? GRID_PAGE
  const rows = await deps.repo.grid({ ...filter, minLikes: 0, sort: 'recent', after, limit: limit + 1 })
  const page = rows.slice(0, limit)
  return ok({
    items: page.map(toGridCapture(thresholds)),
    nextCursor: rows.length > limit ? cursorAfter('recent', page.at(-1)!) : null,
  })
}

/**
 * The captures of a profile (US-05.3; public read, annexe B): its public captures only (the rule of the grids: never
 * in review nor hidden), newest first, by pages; an unknown, banned or leaving account has none (its page is a 404).
 */
export const authorCaptures = (deps: PagedDeps) => (query: PageQuery & { username: string }) =>
  pagedRecentGrid(deps, { authorUsername: query.username }, query)

/** Public captures liked by the signed-in member (Q122, T-57ao: own profile "Liked" tab), newest first. */
export const myLikedCaptures = (deps: PagedDeps) => (query: PageQuery & { userId: string }) =>
  pagedRecentGrid(deps, { likedByUserId: query.userId }, query)

/** Public captures from photographers followed by the signed-in member (US-33.1, T-60), newest first. */
export const followingFeed = (deps: PagedDeps) => (query: PageQuery & { userId: string }) =>
  pagedRecentGrid(deps, { followedByUserId: query.userId }, query)
