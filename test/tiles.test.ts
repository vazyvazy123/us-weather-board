import { describe, expect, it } from "vitest"
import { CITIES } from "../src/demo/cities"
import { generate } from "../src/demo/snapshot"
import type { DayChoice } from "../src/demo/weather"
import { buildTiles, type CityTile } from "../src/tiles/cityModel"
import { columnsFor, tileBoxes, tileRows, tilesHeight, MIN_TILE_H } from "../src/tiles/tileGrid"
import { hitAt, inside, layoutTile, overlaps, spread, type Measure, type TextItem, type TileLayout } from "../src/tiles/tileLayout"
import { paintTiles } from "../src/tiles/tilesPaint"

// The tiles: their grid (rows by latitude, west to east), each tile's layout (labels inside the tile and clear of each
// other, whatever the numbers), the drawing's own rules (lines of one pixel, text of 12 px or more) and hit testing.

/** a stand-in for the canvas's measureText: a little wider than the system font, so the checks are not flattered */
const measure: Measure = (s, size, weight) => s.length * size * (weight >= 600 ? 0.6 : 0.56)
const byLat = new Map(CITIES.map((c) => [c.id, c]))

function layouts(tiles: readonly CityTile[], w: number, h: number): TileLayout[] {
  const cols = columnsFor(w)
  const boxes = tileBoxes({ x: 16, y: 16, w: w - 32, h: tilesHeight(w - 32, h, CITIES.length, 16) - 32 }, tileRows(CITIES, cols), cols)
  return boxes.map((b) => layoutTile(tiles.find((t) => t.id === b.id)!, b, measure))
}

describe("the grid of tiles", () => {
  it("rows the cities north to south, each row west to east", () => {
    const rows = tileRows(CITIES, 6)
    expect(rows).toHaveLength(4)
    const meanLat = rows.map((r) => r.reduce((a, id) => a + byLat.get(id)!.lat, 0) / r.length)
    expect(meanLat).toEqual([...meanLat].sort((a, b) => b - a))
    for (const r of rows) {
      const lons = r.map((id) => byLat.get(id)!.lon)
      expect(lons).toEqual([...lons].sort((a, b) => a - b))
    }
    expect(rows[0][0]).toBe("seattle")
    expect(rows[3][rows[3].length - 1]).toBe("miami")
  })

  it("takes six columns on a wide screen and fewer as it narrows", () => {
    expect([columnsFor(1540), columnsFor(1000), columnsFor(700), columnsFor(400)]).toEqual([6, 4, 3, 2])
  })

  it("fills the area with equal tiles that never overlap", () => {
    const area = { x: 16, y: 16, w: 1528, h: 930 }
    const boxes = tileBoxes(area, tileRows(CITIES, 6), 6)
    expect(boxes).toHaveLength(24)
    for (const b of boxes) expect(inside(b, area)).toBe(true)
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(overlaps(boxes[i], boxes[j])).toBe(false)
  })

  it("grows taller than the window when tiles would get too short to read", () => {
    expect(tilesHeight(1528, 960, 24, 16)).toBe(960)
    expect(tilesHeight(700, 500, 24, 16)).toBeGreaterThanOrEqual(8 * MIN_TILE_H)
  })
})

describe("a tile's layout", () => {
  const cases: Array<[number, DayChoice, number, number]> = [[7, "today", 1528, 930], [7, "tomorrow", 1528, 930], [11, "today", 1180, 700], [23, "today", 700, 900], [42, "tomorrow", 1000, 760]]

  it("keeps every label inside its tile and clear of every other label, for any seed, day and size", () => {
    for (const [seed, day, w, h] of cases) {
      for (const l of layouts(buildTiles(generate(seed), day), w, h)) {
        const frame = l.hits[l.hits.length - 1].box
        const texts = l.items.filter((it): it is TextItem => it.kind === "text")
        for (const t of texts) expect(inside(t.box, frame), `${l.id}: "${t.s}" outside its tile`).toBe(true)
        for (let i = 0; i < texts.length; i++) {
          for (let j = i + 1; j < texts.length; j++) expect(overlaps(texts[i].box, texts[j].box), `${l.id}: "${texts[i].s}" touches "${texts[j].s}"`).toBe(false)
        }
      }
    }
  })

  it("draws a bar for every priced bracket, and your marks beside the brackets they are on", () => {
    const tiles = buildTiles(generate(7), "today")
    const all = layouts(tiles, 1528, 930)
    const priced = tiles.reduce((n, t) => n + [...t.high.brackets, ...t.low.brackets].filter((b) => b.p != null).length, 0)
    const bars = all.reduce((n, l) => n + l.items.filter((it) => it.kind === "rect").length, 0)
    expect(bars).toBe(priced)
    const marks = tiles.reduce((n, t) => n + [...t.high.brackets, ...t.low.brackets].reduce((m, b) => m + b.held.length + b.orders.length, 0), 0)
    const dots = all.reduce((n, l) => n + l.items.filter((it) => it.kind === "dot" && it.ring === "#c4b5fd").length, 0)
    expect(dots).toBeGreaterThanOrEqual(marks)
  })

  it("finds the bracket under the pointer, and the tile elsewhere in it", () => {
    const tiles = buildTiles(generate(7), "today")
    const all = layouts(tiles, 1528, 930)
    const hit = all[3].hits.find((x) => x.ladder === "low" && x.index === 4)!
    expect(hitAt(all, hit.box.x + 20, hit.box.y + hit.box.h / 2)).toMatchObject({ cityId: all[3].id, ladder: "low", index: 4 })
    const frame = all[3].hits[all[3].hits.length - 1].box
    expect(hitAt(all, frame.x + 4, frame.y + 4)).toMatchObject({ cityId: all[3].id, ladder: null, index: null })
    expect(hitAt(all, 2, 2)).toBeNull()
  })

  it("spreads labels that would touch at least a line apart, within their bounds", () => {
    expect(spread([50, 52, 53], 13, 0, 200)).toEqual([50, 63, 76])
    expect(spread([190, 195], 13, 0, 200)).toEqual([187, 200])
    expect(spread([10, 100], 13, 20, 200)).toEqual([20, 100])
  })
})

/** A canvas context that records the width of every stroke and the size of every text it draws. */
function recorder() {
  const widths: number[] = [], sizes: number[] = []
  const state: Record<string, unknown> = { lineWidth: 1, font: "", fillStyle: "", strokeStyle: "", textAlign: "left", textBaseline: "alphabetic", letterSpacing: "0px" }
  const ctx = new Proxy(state, {
    get: (target, key: string) => {
      if (key in target) return target[key]
      if (key === "stroke") return () => widths.push(target.lineWidth as number)
      if (key === "fillText") return () => sizes.push(Number(/(\d+(?:\.\d+)?)px/.exec(target.font as string)?.[1]))
      return () => undefined
    },
    set: (target, key: string, value) => { target[key] = value; return true },
  })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, widths, sizes }
}

describe("the tiles' drawing", () => {
  it("draws lines one pixel wide and text of 12 px or more", () => {
    const r = recorder()
    paintTiles(r.ctx, 1560, 960, layouts(buildTiles(generate(7), "today"), 1528, 930))
    expect(r.widths.length).toBeGreaterThan(100)
    expect(new Set(r.widths)).toEqual(new Set([1]))
    expect(Math.min(...r.sizes)).toBeGreaterThanOrEqual(12)
  })
})
