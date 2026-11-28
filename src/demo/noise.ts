// Smooth seeded noise for the generated weather: 2-D gradient noise (Perlin's construction: a random unit gradient at
// each lattice point, blended with a quintic fade) summed over octaves, and a 1-D version for things that wander in
// time. Values lie roughly in −1..1. PURE.
import { latticeUnit } from "./random"

const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10)

function gradDot(ix: number, iy: number, seed: number, dx: number, dy: number): number {
  const angle = latticeUnit(ix, iy, seed) * Math.PI * 2
  return Math.cos(angle) * dx + Math.sin(angle) * dy
}

/** Gradient noise at (x, y): 0 at every lattice point, smooth in between, about −0.7..0.7. */
export function noise2(x: number, y: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y)
  const fx = x - ix, fy = y - iy
  const u = fade(fx), v = fade(fy)
  const n00 = gradDot(ix, iy, seed, fx, fy), n10 = gradDot(ix + 1, iy, seed, fx - 1, fy)
  const n01 = gradDot(ix, iy + 1, seed, fx, fy - 1), n11 = gradDot(ix + 1, iy + 1, seed, fx - 1, fy - 1)
  return (n00 + (n10 - n00) * u) * (1 - v) + (n01 + (n11 - n01) * u) * v
}

/** Octaves of gradient noise, each twice as fine and half as strong, scaled to about −1..1. */
export function fbm2(x: number, y: number, seed: number, octaves = 3): number {
  let sum = 0, amp = 1, norm = 0, f = 1
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise2(x * f, y * f, seed + o * 1013)
    norm += amp
    amp *= 0.5
    f *= 2
  }
  return (sum / norm) * 1.5
}

/** Smooth 1-D noise at t: random values at whole t blended with the quintic fade, in −1..1. */
export function noise1(t: number, seed: number): number {
  const i = Math.floor(t)
  const a = latticeUnit(i, 7, seed) * 2 - 1, b = latticeUnit(i + 1, 7, seed) * 2 - 1
  return a + (b - a) * fade(t - i)
}
