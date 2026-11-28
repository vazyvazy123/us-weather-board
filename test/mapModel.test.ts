import { describe, expect, it } from "vitest"
import { generate } from "../src/demo/snapshot"
import { isNorthEast, mapFit, mapMarks, markAt, moneyRadius } from "../src/map/mapModel"
import { OUTLINE_W, placeUs } from "../src/map/usMap"
import { buildTiles } from "../src/tiles/cityModel"
import { inside, overlaps, type Measure } from "../src/tiles/tileLayout"

// The map's marks: money circles, labels only where you bet, clear of each other and of the circles, the crowded
// north-east's in a column at sea; and finding the city under the pointer.

const measure: Measure = (s, size, weight) => s.length * size * (weight >= 600 ? 0.6 : 0.56)
const W = 1560, H = 950
const area = { x: 0, y: 0, w: W, h: H }

describe("the map's frame", () => {
  it("fits the lower 48 inside the drawing and leaves room at the right for the labels at sea", () => {
    const fit = mapFit(W, H)
    expect(fit.ox).toBeGreaterThan(0)
    expect(fit.oy).toBeGreaterThanOrEqual(0)
    expect(fit.ox + OUTLINE_W * fit.k).toBeLessThan(W - 100)
  })
})

describe("the money circles", () => {
  it("grow with the money at risk, by area, and vanish without any", () => {
    expect(moneyRadius(0)).toBe(0)
    expect(moneyRadius(100)).toBeLessThan(moneyRadius(400))
    expect(moneyRadius(400) - 5).toBeCloseTo(2 * (moneyRadius(100) - 5), 9)
  })
})

describe("the marks", () => {
  for (const seed of [7, 11, 23, 42]) {
    const tiles = buildTiles(generate(seed), "today")
    const fit = mapFit(W, H)
    const marks = mapMarks(tiles, fit, area, measure)

    it(`puts every city at its place, sized by your money there (seed ${seed})`, () => {
      expect(marks).toHaveLength(tiles.length)
      for (const [i, m] of marks.entries()) {
        expect([m.x, m.y]).toEqual(placeUs(fit, tiles[i].lon, tiles[i].lat))
        expect(m.radius).toBe(moneyRadius(tiles[i].costCents))
      }
    })

    it(`labels only the cities you bet in, inside the map, clear of each other and of other cities' circles (seed ${seed})`, () => {
      const labelled = marks.filter((m) => m.label)
      for (const m of marks) if (m.label) expect(m.radius > 0 || m.settledCents != null).toBe(true)
      for (const m of labelled) expect(inside(m.label!, area)).toBe(true)
      for (let i = 0; i < labelled.length; i++) {
        for (let j = i + 1; j < labelled.length; j++) expect(overlaps(labelled[i].label!, labelled[j].label!)).toBe(false)
        for (const other of marks) {
          if (other === labelled[i]) continue
          const r = Math.max(other.radius, 3) + 2
          expect(overlaps(labelled[i].label!, { x: other.x - r, y: other.y - r, w: 2 * r, h: 2 * r }), `${labelled[i].id} over ${other.id}`).toBe(false)
        }
      }
    })

    it(`sends the north-east's labels to a column at sea, north first, each with a leader (seed ${seed})`, () => {
      const ne = marks.filter((m) => m.label && isNorthEast(tiles.find((t) => t.id === m.id)!.lon, tiles.find((t) => t.id === m.id)!.lat))
        .sort((a, b) => a.y - b.y)
      for (const m of ne) {
        expect(m.label!.leader).toBe(true)
        expect(m.label!.x).toBeGreaterThan(placeUs(fit, -71, 42)[0])
      }
      const ys = ne.map((m) => m.label!.y)
      expect(ys).toEqual([...ys].sort((a, b) => a - b))
    })
  }

  it("finds the city nearest the pointer within reach of its circle, and nothing far from any", () => {
    const marks = mapMarks(buildTiles(generate(7), "today"), mapFit(W, H), area, measure)
    const denver = marks.find((m) => m.id === "denver")!
    expect(markAt(marks, denver.x + 3, denver.y - 2)?.id).toBe("denver")
    expect(markAt(marks, 2, H - 2)).toBeNull()
  })
})
