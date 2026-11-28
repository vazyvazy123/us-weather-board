// Seeded randomness for the generator: a small fast generator (mulberry32), independent streams named by a label, and
// a lattice hash for noise. The same seed and label always give the same numbers. PURE.

/** FNV-1a over a string, to an unsigned 32-bit integer. */
export function hashString(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** Mixes integers into one unsigned 32-bit hash (a murmur-style finaliser per input). */
export function hashInts(...xs: number[]): number {
  let h = 0x9e3779b9
  for (const x of xs) {
    let k = Math.imul(x | 0, 0xcc9e2d51)
    k = (k << 15) | (k >>> 17)
    h ^= Math.imul(k, 0x1b873593)
    h = Math.imul((h << 13) | (h >>> 19), 5) + 0xe6546b64
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

export interface Rng {
  /** uniform in [0, 1) */
  next(): number
  /** uniform in [a, b) */
  range(a: number, b: number): number
  /** a whole number from a to b, both included */
  int(a: number, b: number): number
  pick<T>(xs: readonly T[]): T
  /** standard normal */
  normal(): number
  chance(p: number): boolean
}

/** A generator for `seed` and stream `label`: streams with different labels do not move each other. */
export function rngFor(seed: number, label: string): Rng {
  let a = hashInts(seed, hashString(label))
  const next = (): number => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: (xs) => xs[Math.floor(next() * xs.length)],
    normal: () => {
      const u = Math.max(1e-12, next()), v = next()
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
    },
    chance: (p) => next() < p,
  }
}

/** A hash of a lattice point and seed to [0, 1). */
export const latticeUnit = (ix: number, iy: number, seed: number): number => hashInts(ix, iy, seed) / 4294967296
