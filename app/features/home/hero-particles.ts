// Particles of the home hero (US-24.5, Q123): fireflies and moon dust, drawn once with a seeded generator, so the server
// and the client render the same list. Positions are in % of the 16:9 frame of the image, so that a particle set in the
// moonbeam stays there at every size. The animations are CSS only (HomeHero.vue).

export const FIREFLIES = 8
export const DUST = 12

const SEED = 20261214
// Anchors measured on the image: the moonbeam and the two lanterns
const BEAM_TOP = { x: 28, y: 8 }
const BEAM_BOTTOM = { x: 32, y: 46 }
const LANTERNS = [
  { x: 21, y: 39 },
  { x: 56.5, y: 41 },
]
// The text block sits at the bottom left: no particle is drawn there
const inTextZone = (x: number, y: number) => x < 48 && y > 52

export type Firefly = {
  x: number
  y: number
  size: number
  dx: number
  duration: number
  delay: number
  blink: number
  warm: boolean
}

export type Dust = {
  /** Place along the moonbeam, 0 at the top, 1 at the bottom */
  t: number
  x: number
  y: number
  size: number
  duration: number
  delay: number
}

export function heroParticles(): { fireflies: Firefly[]; dust: Dust[] } {
  let seed = SEED
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32
    return seed / 2 ** 32
  }
  const between = (min: number, max: number) => min + rnd() * (max - min)
  const round = (value: number) => Math.round(value * 10) / 10

  const spot = () => {
    if (rnd() < 0.4) {
      const lantern = LANTERNS[Math.floor(rnd() * LANTERNS.length)]!
      return { x: lantern.x + between(-6, 6), y: lantern.y + between(-5, 9) }
    }
    return { x: between(4, 96), y: between(40, 90) }
  }
  const fireflies = Array.from({ length: FIREFLIES }, (): Firefly => {
    // Drawn again rather than kept when it falls in the text zone
    let at = spot()
    while (inTextZone(at.x, at.y)) at = spot()
    return {
      x: round(at.x),
      y: round(at.y),
      size: round(between(2.5, 5.5)),
      dx: round(between(-40, 40)),
      duration: round(between(14, 26)),
      delay: round(-between(0, 26)),
      blink: round(between(2.2, 4.5)),
      warm: rnd() < 0.55,
    }
  })

  const dust = Array.from({ length: DUST }, (): Dust => {
    const t = rnd()
    const centre = BEAM_TOP.x + (BEAM_BOTTOM.x - BEAM_TOP.x) * t
    const halfWidth = 3 + 9 * t
    return {
      t,
      x: round(centre + between(-halfWidth, halfWidth)),
      y: round(BEAM_TOP.y + (BEAM_BOTTOM.y - BEAM_TOP.y) * t + between(-2, 2)),
      size: round(between(1.2, 2.8)),
      duration: round(between(16, 30)),
      delay: round(-between(0, 30)),
    }
  })

  return { fireflies, dust }
}
