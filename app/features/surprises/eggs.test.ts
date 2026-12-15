import { describe, expect, it } from 'vitest'
import { AFK_IDLE_MS, isIdle, withAfkPrefix } from './eggs'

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
})
