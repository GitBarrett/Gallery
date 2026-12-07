import { avatarPath } from '../../../../shared/domain/avatar-file'
import { err, ok, type Result } from '../../../../shared/domain/result'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import { notSanctioned, requireVerified, type Actor } from '../../identity'
import type { SocialError } from './likes'
import type { FollowsRepository } from './ports'

export const FOLLOW_SUGGESTIONS = 6

/** Follows a photographer by username (US-33.1, US-33.2): refuses self-follow, notifies once on new follow. */
export const followUser =
  (deps: { uow: UnitOfWork<FollowsRepository> }) =>
  async (cmd: {
    actor: Actor
    username: string
  }): Promise<Result<{ following: boolean; followers: number }, SocialError>> => {
    const verified = requireVerified(cmd.actor)
    if (!verified.ok) return verified
    const active = notSanctioned(cmd.actor)
    if (!active.ok) return active

    return deps.uow.run(async (repo, publish) => {
      const target = await repo.findTarget(cmd.username)
      if (!target) return err({ kind: 'not_found' })
      if (target.id === cmd.actor.id) return err({ kind: 'forbidden', reason: 'self_follow' })
      const { changed, followers } = await repo.follow(cmd.actor.id, target.id)
      if (changed) {
        publish({ topic: 'notifications', payload: { type: 'follow', userId: target.id, actorId: cmd.actor.id } })
      }
      return ok({ following: true, followers })
    })
  }

/** Unfollows a photographer (US-33.1). */
export const unfollowUser =
  (deps: { repo: FollowsRepository }) =>
  async (cmd: {
    actor: Actor
    username: string
  }): Promise<Result<{ following: boolean; followers: number }, SocialError>> => {
    const target = await deps.repo.findTarget(cmd.username)
    if (!target) return err({ kind: 'not_found' })
    const { followers } = await deps.repo.unfollow(cmd.actor.id, target.id)
    return ok({ following: false, followers })
  }

/** Reads follow state and follower count of a photographer. */
export const getFollowState =
  (deps: { repo: FollowsRepository }) =>
  async (cmd: {
    viewerId: string | null
    username: string
  }): Promise<Result<{ following: boolean; followers: number }, SocialError>> => {
    const target = await deps.repo.findTarget(cmd.username)
    if (!target) return err({ kind: 'not_found' })
    return ok(await deps.repo.state(cmd.viewerId, target.id))
  }

/** Suggests up to 6 active photographers when the member's following feed is empty (US-33.3). */
export const suggestedPhotographers =
  (deps: { repo: FollowsRepository }) => async (cmd: { viewerId: string; limit?: number }) => {
    const rows = await deps.repo.suggestedPhotographers(cmd.viewerId, cmd.limit ?? FOLLOW_SUGGESTIONS)
    return rows.map((r) => ({
      username: r.username,
      avatarUrl: avatarPath(r.username, r.avatarKey),
      capturesCount: r.capturesCount,
    }))
  }
