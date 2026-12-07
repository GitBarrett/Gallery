import type { ContestEligibilityResponse, ContestEntriesResponse } from '../../../../shared/contracts/contests'
import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { Actor } from '../../identity'
import { checkCaptureEligibility, checkMemberEligibility } from '../domain/eligibility'
import type { ContestError } from './contests'
import type { ContestEntriesRepository } from './ports'

export const listEligibility =
  (deps: { repo: ContestEntriesRepository; clock: Clock }) =>
  async (query: { slug: string; actor: Actor }): Promise<Result<ContestEligibilityResponse, ContestError>> => {
    const contest = await deps.repo.findContestBySlug(query.slug)
    if (!contest || contest.status !== 'open') return err({ kind: 'not_found' })
    const profile = await deps.repo.memberProfile(query.actor.id)
    if (!profile) return err({ kind: 'not_found' })

    const memberCheck = checkMemberEligibility({
      emailVerified: query.actor.emailVerified,
      status: query.actor.status,
      createdAt: profile.createdAt,
      contestBanUntil: profile.contestBanUntil,
      now: deps.clock.now(),
    })

    const [hasActiveEntry, photos, enteredIds] = await Promise.all([
      deps.repo.hasActiveEntry(contest.id, query.actor.id),
      deps.repo.listMemberPhotos(query.actor.id),
      deps.repo.activeEnteredPhotoIds(query.actor.id),
    ])

    return ok({
      memberEligible: memberCheck.eligible,
      memberReason: memberCheck.eligible ? null : memberCheck.reason,
      hasActiveEntry,
      captures: photos.map((photo) => {
        const res = checkCaptureEligibility({ photo, criteria: contest.criteria, alreadyEnteredIds: enteredIds })
        return {
          id: photo.id,
          title: photo.title,
          eligible: res.eligible,
          reason: res.eligible ? null : res.reason,
        }
      }),
    })
  }

/** US-41.1–41.5: submits an eligible capture to an open contest; 403 for another member's capture; 409 if already entered. */
export const submitEntry =
  (deps: { repo: ContestEntriesRepository; clock: Clock }) =>
  async (cmd: { slug: string; photoId: string; actor: Actor }): Promise<Result<void, ContestError>> => {
    const contest = await deps.repo.findContestBySlug(cmd.slug)
    if (!contest) return err({ kind: 'not_found' })
    if (contest.status !== 'open') return err({ kind: 'conflict', reason: 'contest_not_open' })

    const profile = await deps.repo.memberProfile(cmd.actor.id)
    if (!profile) return err({ kind: 'not_found' })
    const memberCheck = checkMemberEligibility({
      emailVerified: cmd.actor.emailVerified,
      status: cmd.actor.status,
      createdAt: profile.createdAt,
      contestBanUntil: profile.contestBanUntil,
      now: deps.clock.now(),
    })
    if (!memberCheck.eligible) return err({ kind: 'forbidden', reason: 'role' })

    if (await deps.repo.hasActiveEntry(contest.id, cmd.actor.id)) {
      return err({ kind: 'conflict', reason: 'already_entered' })
    }

    const photo = await deps.repo.findPhoto(cmd.photoId)
    if (!photo) return err({ kind: 'not_found' })
    if (photo.userId !== cmd.actor.id) return err({ kind: 'forbidden', reason: 'owner' })

    const enteredIds = await deps.repo.activeEnteredPhotoIds(cmd.actor.id)
    const captureCheck = checkCaptureEligibility({ photo, criteria: contest.criteria, alreadyEnteredIds: enteredIds })
    if (!captureCheck.eligible) {
      return err({ kind: 'invalid', field: 'photoId', reason: captureCheck.reason })
    }

    await deps.repo.createEntry(contest.id, cmd.actor.id, photo.id)
    return ok(undefined)
  }

/** US-41.4: withdraws the member's active entry while the contest is still open. */
export const withdrawEntry =
  (deps: { repo: ContestEntriesRepository }) =>
  async (cmd: { slug: string; actor: Actor }): Promise<Result<void, ContestError>> => {
    const contest = await deps.repo.findContestBySlug(cmd.slug)
    if (!contest) return err({ kind: 'not_found' })
    if (contest.status !== 'open') return err({ kind: 'conflict', reason: 'contest_not_open' })
    const removed = await deps.repo.withdrawActiveEntry(contest.id, cmd.actor.id)
    if (!removed) return err({ kind: 'not_found' })
    return ok(undefined)
  }

/** US-42.1, US-42.4, US-12.4, US-46.2: lists entries (empty when cancelled; hides score/rank during open blindVote). */
export const listContestEntries =
  (deps: { repo: ContestEntriesRepository }) =>
  async (query: { slug: string }): Promise<Result<ContestEntriesResponse, ContestError>> => {
    const contest = await deps.repo.findContestBySlug(query.slug)
    if (!contest || contest.status === 'draft') return err({ kind: 'not_found' })
    if (contest.status === 'cancelled') return ok({ blindVote: contest.blindVote, items: [] })

    const rows = await deps.repo.listContestEntries(contest.id)
    const hideScores = contest.blindVote && contest.status === 'open'
    return ok({
      blindVote: contest.blindVote,
      items: rows.map((r) => ({
        id: r.id,
        photoId: r.photoId,
        photoRemoved: r.photoRemoved,
        title: r.title,
        author: { username: r.authorUsername },
        score: hideScores ? null : r.score,
        rank: hideScores ? null : r.rank,
        submittedAt: r.submittedAt.toISOString(),
      })),
    })
  }
