import { describe, expect, it } from 'vitest'
import { AFK_IDLE_MS, isIdle, registerPoke, withAfkPrefix } from './eggs'

describe('easter eggs rules (US-80.5)', () => {
  it('US-80.5 is idle only after 5 minutes without interaction', () => {
    const last = Date.parse('2026-12-14T12:00:00Z')
    expect(AFK_IDLE_MS).toBe(5 * 60_000)
    expect(isIdle(last, last + AFK_IDLE_MS - 1)).toBe(false)
    expect(isIdle(last, last + AFK_IDLE_MS)).toBe(true)
  })

  it('US-80.5 prefixes the tab title while AFK, and only then', () => {
    expect(withAfkPrefix('Legendary Shots', true)).toBe('<AFK> Legendary Shots')
    expect(withAfkPrefix('Legendary Shots', false)).toBe('Legendary Shots')
  })

  it('US-80.4 the tenth poke within five seconds triggers the bubble and resets the count', () => {
    let pokes: number[] = []
    let poked = false
    for (let i = 0; i < 9; i++) ({ pokes, poked } = registerPoke(pokes, 1_000 + i * 400))
    expect(poked).toBe(false)
    ;({ pokes, poked } = registerPoke(pokes, 1_000 + 9 * 400))
    expect(poked).toBe(true)
    expect(pokes).toEqual([])
  })

  it('US-80.4 pokes older than five seconds no longer count', () => {
    let pokes: number[] = []
    for (let i = 0; i < 9; i++) ({ pokes } = registerPoke(pokes, i * 1_000))
    // the first poke (t=0) is now 6 s old: the tenth one is not within the window
    const result = registerPoke(pokes, 9_000 + 6_000)
    expect(result.poked).toBe(false)
  })
})
