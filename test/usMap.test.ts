import { describe, expect, it } from "vitest"
import { CITIES } from "../src/demo/cities"
import { buildLandMask, insideOutline, isLand } from "../src/map/landMask"
import { fitUs, OUTLINE_H, OUTLINE_W, outlineParts, placeUs, projectUs, ringPoints, unprojectUs } from "../src/map/usMap"

// The Albers projection, the fitted map, and the outline built from the census states: each edge kept once, shared by
// exactly the two states it divides, every ring a closed chain of edges.

describe("the projection", () => {
  it("undoes itself: a place projected and taken back is where it was", () => {
    for (let lon = -124; lon <= -67; lon += 7) {
      for (let lat = 25; lat <= 49; lat += 4) {
        const [x, y] = projectUs(lon, lat)
        const [lon2, lat2] = unprojectUs(x, y)
        expect(lon2).toBeCloseTo(lon, 6)
        expect(lat2).toBeCloseTo(lat, 6)
      }
    }
  })

  it("puts the corners of the lower 48 inside the outline, north up and east to the right", () => {
    const [sx, sy] = projectUs(-122.3, 47.6), [mx, my] = projectUs(-80.2, 25.8), [bx, by] = projectUs(-71.1, 42.4)
    for (const [x, y] of [[sx, sy], [mx, my], [bx, by]]) {
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(OUTLINE_W)
      expect(y).toBeGreaterThan(0)
      expect(y).toBeLessThan(OUTLINE_H)
    }
    expect(sy).toBeLessThan(my)
    expect(sx).toBeLessThan(bx)
  })

  it("keeps the standard parallel's scale: a degree of longitude at 37.5° N is about as long as one at 45.5° N relative to its cosine", () => {
    const len = (lat: number): number => projectUs(-95, lat)[0] - projectUs(-96, lat)[0]
    expect(len(29.5) / Math.cos((29.5 * Math.PI) / 180)).toBeCloseTo(len(45.5) / Math.cos((45.5 * Math.PI) / 180), 1)
  })
})

describe("the fitted map", () => {
  it("is as large as fits in the box less its padding, centred", () => {
    const fit = fitUs({ x: 10, y: 20, w: 1600, h: 900 }, 12)
    expect(fit.k).toBeCloseTo(Math.min((1600 - 24) / OUTLINE_W, (900 - 24) / OUTLINE_H), 9)
    expect(fit.ox + (OUTLINE_W * fit.k) / 2).toBeCloseTo(10 + 800, 6)
    expect(fit.oy + (OUTLINE_H * fit.k) / 2).toBeCloseTo(20 + 450, 6)
  })

  it("places a city by the fitted scale and offset", () => {
    const fit = fitUs({ x: 0, y: 0, w: 1400, h: 900 }, 0)
    const [x, y] = projectUs(-104.99, 39.74)
    expect(placeUs(fit, -104.99, 39.74)).toEqual([fit.ox + x * fit.k, fit.oy + y * fit.k])
  })
})

describe("the outline", () => {
  const { arcs, rings, coast, borders } = outlineParts
  const uses = new Map<number, number>()
  for (const ring of rings) for (const a of ring) { const i = a < 0 ? ~a : a; uses.set(i, (uses.get(i) ?? 0) + 1) }

  it("holds every point inside its own box", () => {
    for (const arc of arcs) {
      for (let i = 0; i < arc.length; i += 2) {
        expect(arc[i]).toBeGreaterThanOrEqual(0)
        expect(arc[i]).toBeLessThanOrEqual(OUTLINE_W)
        expect(arc[i + 1]).toBeGreaterThanOrEqual(0)
        expect(arc[i + 1]).toBeLessThanOrEqual(OUTLINE_H)
      }
    }
  })

  it("keeps each shared edge once: a border arc is used by the two rings it divides, a coast arc by one, and every arc is one or the other", () => {
    // the only arcs used more often are single points where four states meet
    const point = (a: number): boolean => arcs[a].every((v, i) => v === arcs[a][i % 2])
    expect(borders.every((a) => uses.get(a) === 2 || point(a))).toBe(true)
    expect(borders.filter((a) => uses.get(a) === 2).length).toBeGreaterThan(100)
    expect(coast.every((a) => uses.get(a) === 1)).toBe(true)
    expect(new Set([...coast, ...borders]).size).toBe(arcs.length)
  })

  it("chains each ring's arcs end to start, closing where it began", () => {
    const ends = (a: number): [number, number, number, number] => {
      const pts = arcs[a < 0 ? ~a : a], n = pts.length
      const first: [number, number] = [pts[0], pts[1]], last: [number, number] = [pts[n - 2], pts[n - 1]]
      return a < 0 ? [...last, ...first] : [...first, ...last]
    }
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) {
        const [, , ex, ey] = ends(ring[i]), [nx, ny] = ends(ring[(i + 1) % ring.length])
        expect([ex, ey]).toEqual([nx, ny])
      }
    }
    for (const r of ringPoints()) expect([r[r.length - 2], r[r.length - 1]]).toEqual([r[0], r[1]])
  })

  it("holds every city inside it, and the sea off the coasts outside", () => {
    for (const c of CITIES) expect(insideOutline(...projectUs(c.lon, c.lat)), c.name).toBe(true)
    for (const [lon, lat] of [[-70, 32], [-127, 40], [-90, 26], [-60, 44], [-87.3, 43.5]]) expect(insideOutline(...projectUs(lon, lat))).toBe(false)
  })

  it("rasterises to a mask that agrees with the exact outline everywhere but along the coast", () => {
    const mask = buildLandMask(2)
    let agree = 0, n = 0
    for (let x = 5; x < OUTLINE_W; x += 9) for (let y = 5; y < OUTLINE_H; y += 9) { n++; if (isLand(mask, x, y) === insideOutline(x, y)) agree++ }
    expect(agree / n).toBeGreaterThan(0.98)
  })
})
