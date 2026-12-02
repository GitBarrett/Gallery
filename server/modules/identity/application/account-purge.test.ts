import { describe, expect, it } from 'vitest'
import { inMemoryUnitOfWork } from '../../../../tests/fakes/in-memory-unit-of-work'
import { purgeAccount, PURGES_PER_DAY, queueAccountPurges, type AccountPurgeRepository } from './account-purge'

const NOW = new Date('2026-12-31T03:15:00Z')
const clock = { now: () => NOW }
const THIRTY_DAYS_AGO = new Date('2026-12-01T03:15:00Z')

function setup(due: string[]) {
  const calls: string[] = []
  const repo: AccountPurgeRepository = {
    async duePurges(before, limit) {
      calls.push(`due ${before.toISOString()} ${limit}`)
      return due
    },
    async isDue(userId, before) {
      calls.push(`isDue ${before.toISOString()}`)
      return due.includes(userId)
    },
    async purge(userId, before, ref) {
      calls.push(`purge ${userId} ${ref}`)
      return due.includes(userId)
    },
  }
  const media = { purge: async (userId: string) => void calls.push(`media ${userId}`) }
  const fingerprint = async (value: string) => (value === 'account:u-ash' ? 'a1b2c3d4e5f6' : '000000000000')
  return { repo, media, fingerprint, calls }
}

describe('queueAccountPurges', () => {
  it('US-09.2 sends one account-purge message per account pending deletion for 30 days', async () => {
    const { repo, calls } = setup(['u-ash', 'u-jaina'])
    const { uow, sent } = inMemoryUnitOfWork(repo)
    expect(await queueAccountPurges({ uow, clock })()).toBe(2)
    expect(calls).toEqual([`due ${THIRTY_DAYS_AGO.toISOString()} ${PURGES_PER_DAY}`])
    expect(sent()).toEqual([
      { topic: 'account-purge', payload: { userId: 'u-ash' } },
      { topic: 'account-purge', payload: { userId: 'u-jaina' } },
    ])
  })
})

describe('purgeAccount', () => {
  it('US-09.2 removes the files first, then the rows, the audit log keeping a pseudonym', async () => {
    const deps = setup(['u-ash'])
    expect(await purgeAccount({ ...deps, clock })({ userId: 'u-ash' })).toBe('purged')
    expect(deps.calls).toEqual([
      `isDue ${THIRTY_DAYS_AGO.toISOString()}`,
      'media u-ash',
      'purge u-ash deleted:a1b2c3d4',
    ])
  })

  it('US-09.4 US-09.2 skips a cancelled or already purged account: nothing removed', async () => {
    const deps = setup([])
    expect(await purgeAccount({ ...deps, clock })({ userId: 'u-ash' })).toBe('skipped')
    expect(deps.calls).toEqual([`isDue ${THIRTY_DAYS_AGO.toISOString()}`])
  })
})
