import { describe, expect, it, vi } from 'vitest'
import { createSequenceDetector, detectSearchEasterEgg, KONAMI_SEQUENCE, seasonalAccessory } from './konami'

describe('easter eggs (US-80, T-72)', () => {
  it('US-80.1 detects Konami sequence outside inputs and ignores keys inside inputs', () => {
    const matched = vi.fn()
    const feed = createSequenceDetector(KONAMI_SEQUENCE, matched)

    const fakeInput = { tagName: 'INPUT', isContentEditable: false } as unknown as EventTarget
    for (const k of KONAMI_SEQUENCE) {
      expect(feed(k, fakeInput)).toBe(false)
    }
    expect(matched).not.toHaveBeenCalled()

    const bodyTarget = { tagName: 'BODY', isContentEditable: false } as unknown as EventTarget
    for (let i = 0; i < KONAMI_SEQUENCE.length - 1; i++) {
      expect(feed(KONAMI_SEQUENCE[i]!, bodyTarget)).toBe(false)
    }
    expect(feed('A', bodyTarget)).toBe(true)
    expect(matched).toHaveBeenCalledTimes(1)
  })

  it('US-80.3 & US-80.6 detects search commands and seasonal dates in Europe/Paris', () => {
    expect(detectSearchEasterEgg('/dance')).toBe('dance')
    expect(detectSearchEasterEgg('/afk')).toBe('afk')
    expect(detectSearchEasterEgg('mrglglgl')).toBe('mrgl')
    expect(detectSearchEasterEgg('LEEROY')).toBe('leeroy')
    expect(detectSearchEasterEgg('nagrand')).toBeNull()

    expect(seasonalAccessory(new Date('2026-11-23T12:00:00Z'))).toBe('anniversary')
    expect(seasonalAccessory(new Date('2026-10-31T12:00:00Z'))).toBe('halloween')
    expect(seasonalAccessory(new Date('2026-12-07T12:00:00Z'))).toBeNull()
  })
})
