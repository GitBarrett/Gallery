import { describe, expect, it } from 'vitest'
import { DUST, FIREFLIES, heroParticles } from './hero-particles'

describe('hero particles', () => {
  // Q123 (D4): 8 fireflies and 12 dust grains, on the image, never under the text
  it('US-24.5 draws 8 fireflies and 12 grains of moon dust', () => {
    const { fireflies, dust } = heroParticles()
    expect(fireflies).toHaveLength(FIREFLIES)
    expect(dust).toHaveLength(DUST)
    expect([FIREFLIES, DUST]).toEqual([8, 12])
  })

  it('US-24.5 gives the same particles at every call (deterministic, no hydration mismatch)', () => {
    expect(heroParticles()).toEqual(heroParticles())
  })

  it('US-24.5 keeps every particle out of the text zone (x < 48 and y > 52)', () => {
    const { fireflies, dust } = heroParticles()
    for (const p of [...fireflies, ...dust]) {
      expect(p.x < 48 && p.y > 52).toBe(false)
    }
  })

  it('US-24.5 keeps all the dust in the moonbeam (centre 28 + 4t, half-width 3 + 9t)', () => {
    // 0.05 tolerance: the positions are rounded to 0.1
    for (const d of heroParticles().dust) {
      expect(Math.abs(d.x - (28 + 4 * d.t))).toBeLessThanOrEqual(3 + 9 * d.t + 0.05)
      expect(Math.abs(d.y - (8 + 38 * d.t))).toBeLessThanOrEqual(2 + 0.05)
    }
  })
})
