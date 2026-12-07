// contests module (03-architecture.md § Modules, T-64a-d, v1.x behind features.contests).
export type {
  ContestEntriesRepository,
  ContestEntryRow,
  ContestScoringRepository,
  ContestsRepository,
  StoredContest,
} from './application/ports'
export {
  cancelContest,
  createContest,
  getContestWinnerForPhoto,
  getPublicContest,
  listAdminContests,
  listPublicContests,
  publishContest,
  runContestLifecycle,
  toContestSummary,
  updateContest,
  type ContestError,
} from './application/contests'
export { listContestEntries, listEligibility, submitEntry, withdrawEntry } from './application/entries'
export { disqualifyContestEntry, recomputeContestScores, recordContestLikeSignal } from './application/scoring'
export {
  drizzleContestEntriesRepository,
  drizzleContestScoringRepository,
  drizzleContestsRepository,
} from './infrastructure/drizzle-contests-repository'
export { orThrow } from './interface/contests-http'
