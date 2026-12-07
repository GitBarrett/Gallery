import { describe, expect, it, vi } from 'vitest'
import type { UnitOfWork } from '../../../platform/unit-of-work'
import type { Actor } from '../../identity'
import { followUser, getFollowState, suggestedPhotographers, unfollowUser } from './follows'
import type { FollowsRepository } from './ports'

const actor: Actor = {
  id: 'u-1',
  username: 'Ash',
  role: 'user',
  status: 'active',
  emailVerified: true,
  mfaVerified: false,
  avatar: null,
  reauthAt: null,
}

function makeRepo(overrides: Partial<FollowsRepository> = {}): FollowsRepository {
  return {
    findTarget: async (username) =>
      username.toLowerCase() === 'ysolde'
        ? { id: 'u-2', username: 'Ysolde' }
        : username.toLowerCase() === 'ash'
          ? { id: 'u-1', username: 'Ash' }
          : null,
    follow: async () => ({ changed: true, followers: 1 }),
    unfollow: async () => ({ followers: 0 }),
    state: async () => ({ following: true, followers: 1 }),
    suggestedPhotographers: async () => [
      { username: 'Ysolde', avatarKey: null, capturesCount: 12 },
      { username: 'Thrall', avatarKey: null, capturesCount: 8 },
    ],
    ...overrides,
  }
}

const uowOf = (repo: FollowsRepository): UnitOfWork<FollowsRepository> => ({
  run: (fn) => fn(repo, vi.fn()),
})

describe('follows (US-33)', () => {
  it('US-33.1 follows a photographer and emits a follow notification once', async () => {
    const repo = makeRepo()
    const publish = vi.fn()
    const uow: UnitOfWork<FollowsRepository> = { run: (fn) => fn(repo, publish) }
    const res = await followUser({ uow })({ actor, username: 'Ysolde' })
    expect(res).toEqual({ ok: true, value: { following: true, followers: 1 } })
    expect(publish).toHaveBeenCalledWith({
      topic: 'notifications',
      payload: { type: 'follow', userId: 'u-2', actorId: 'u-1' },
    })

    const unfollowRes = await unfollowUser({ repo })({ actor, username: 'Ysolde' })
    expect(unfollowRes).toEqual({ ok: true, value: { following: false, followers: 0 } })

    const stateRes = await getFollowState({ repo })({ viewerId: 'u-1', username: 'Ysolde' })
    expect(stateRes).toEqual({ ok: true, value: { following: true, followers: 1 } })
  })

  it('US-33.2 refuses self-follow', async () => {
    const res = await followUser({ uow: uowOf(makeRepo()) })({ actor, username: 'Ash' })
    expect(res).toEqual({ ok: false, error: { kind: 'forbidden', reason: 'self_follow' } })
  })

  it('US-33.3 returns active photographer suggestions for empty feed', async () => {
    const list = await suggestedPhotographers({ repo: makeRepo() })({ viewerId: 'u-1' })
    expect(list).toHaveLength(2)
    expect(list[0]).toMatchObject({ username: 'Ysolde', capturesCount: 12 })
  })
})
