import { describe, expect, it } from 'vitest'
import { inMemoryObjectStorage } from '../../../../tests/fakes/in-memory-object-storage'
import { purgeAccountMedia } from './account-media'

const PUBLISHED = '0193a000-0000-7000-8000-0000000000a1'
const INCOMPLETE = '0193a000-0000-7000-8000-0000000000a2'
const USER = '0193a000-0000-7000-8000-0000000000f1'
const AVATAR = '0193a000-0000-7000-8000-0000000000c1'
const PENDING = '0193a000-0000-7000-8000-0000000000c2'

describe('purgeAccountMedia', () => {
  it('US-09.2 sends captures to trash/, deletes uploads and avatar versions, purges their addresses', async () => {
    const { storage, objects } = inMemoryObjectStorage()
    const put = (key: string) => objects.set(key, { bytes: 1, contentType: 'image/webp', data: new Uint8Array([1]) })
    put(`originals/${PUBLISHED}`)
    put(`variants/${PUBLISHED}/800.webp`)
    put(`incoming/${INCOMPLETE}`)
    for (const size of [64, 128, 256]) put(`avatars/${USER}/${AVATAR}/${size}.webp`)
    put(`incoming/avatars/${USER}/${PENDING}`)
    put('originals/someone-else')
    const purged: string[] = []
    await purgeAccountMedia({
      captures: { idsOf: async () => [PUBLISHED, INCOMPLETE] },
      accounts: { findAvatar: async () => ({ current: AVATAR, pending: PENDING }) },
      storage,
      purger: { purge: async (urls) => void purged.push(...urls) },
      siteUrl: 'https://legendaryshots.gg',
    })(USER)
    expect([...objects.keys()].sort()).toEqual(
      ['originals/someone-else', `trash/originals/${PUBLISHED}`, `trash/variants/${PUBLISHED}/800.webp`].sort(),
    )
    expect(purged).toContain(`https://legendaryshots.gg/img/${PUBLISHED}/800`)
    expect(purged).toContain(`https://legendaryshots.gg/avatar/${USER}/${AVATAR}/256`)
  })

  it('US-09.2 an account without capture nor avatar: nothing to do', async () => {
    const { storage, objects } = inMemoryObjectStorage()
    const purged: string[] = []
    await purgeAccountMedia({
      captures: { idsOf: async () => [] },
      accounts: { findAvatar: async () => null },
      storage,
      purger: { purge: async (urls) => void purged.push(...urls) },
      siteUrl: 'https://legendaryshots.gg',
    })(USER)
    expect(objects.size).toBe(0)
    expect(purged).toEqual([])
  })
})
