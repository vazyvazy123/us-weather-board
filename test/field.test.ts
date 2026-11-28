import { describe, expect, it } from "vitest"
import { fieldOf, fieldPixels, isolines, valueAt, type PlaceTemp } from "../src/map/field"
import { fitUs, placeUs } from "../src/map/usMap"

// The temperature field: stations blended into a grid of cells, the cells' colours, and the lines every few degrees.

const fit = fitUs({ x: 0, y: 0, w: 1600, h: 1000 }, 0)
/** a station every degree from 105° W to 85° W and 30° N to 45° N, 30 °F in the west warming 2 °F a degree eastward */
const gradient: PlaceTemp[] = []
for (let lon = -105; lon <= -85; lon++) for (let lat = 30; lat <= 45; lat++) gradient.push([lon, lat, 30 + (lon + 105) * 2])
const at = (values: Float32Array, gw: number, lon: number, lat: number): number => {
  const [x, y] = placeUs(fit, lon, lat)
  return values[Math.floor(y / 4) * gw + Math.floor(x / 4)]
}

describe("the field", () => {
  const f = fieldOf(gradient, fit, 1600, 1000, { cell: 4 })

  it("blends the stations near each cell into a smooth surface that follows them", () => {
    expect(at(f.values, f.gw, -100, 38)).toBeCloseTo(40, 0)
    expect(at(f.values, f.gw, -90, 38)).toBeCloseTo(60, 0)
    expect(at(f.values, f.gw, -95.5, 37.5)).toBeGreaterThan(47.5)
    expect(at(f.values, f.gw, -95.5, 37.5)).toBeLessThan(51.5)
  })

  it("leaves cells with no station within reach empty", () => {
    expect(Number.isNaN(at(f.values, f.gw, -120, 47))).toBe(true)
    expect(Number.isNaN(at(f.values, f.gw, -72, 42))).toBe(true)
  })

  it("keeps a lone station's own value near it: the kernel is softened, not spiked", () => {
    const lone = fieldOf([[-98, 39, 55]], fit, 1600, 1000, { cell: 4 })
    expect(at(lone.values, lone.gw, -98, 39)).toBeCloseTo(55, 6)
  })

  it("works out only the cells asked for", () => {
    const only = new Uint8Array(f.gw * f.gh)
    const [x, y] = placeUs(fit, -95, 38)
    only[Math.floor(y / 4) * f.gw + Math.floor(x / 4)] = 1
    const some = fieldOf(gradient, fit, 1600, 1000, { cell: 4, only })
    expect([...some.values].filter((v) => !Number.isNaN(v))).toHaveLength(1)
  })

  it("colours a pixel per cell, transparent where empty and opaque where it has a value", () => {
    const px = fieldPixels(f)
    expect(px.length).toBe(f.gw * f.gh * 4)
    const k = f.values.findIndex((v) => !Number.isNaN(v)), empty = f.values.findIndex((v) => Number.isNaN(v))
    expect(px[k * 4 + 3]).toBe(255)
    expect(px[empty * 4 + 3]).toBe(0)
  })

  it("reads a value anywhere by blending the four cells around it", () => {
    const [x, y] = placeUs(fit, -95, 38)
    const v = valueAt(f, x, y)
    expect(v).not.toBeNull()
    expect(v as number).toBeCloseTo(50, 0)
    expect(valueAt(f, 2, 2)).toBeNull()
  })
})

describe("the field's lines", () => {
  it("are drawn at whole steps between its lowest and highest, as segments of four numbers", () => {
    const lines = isolines(fieldOf(gradient, fit, 1600, 1000, { cell: 4 }), 10)
    expect([...lines.keys()].every((l) => l % 10 === 0 && l >= 30 && l <= 70)).toBe(true)
    expect([...lines.keys()]).toEqual(expect.arrayContaining([40, 50, 60]))
    expect([...lines.values()].every((s) => s.length > 0 && s.length % 4 === 0)).toBe(true)
  })

  it("run where the field crosses their level", () => {
    const lines = isolines(fieldOf(gradient, fit, 1600, 1000, { cell: 4 }), 10)
    const [x50] = placeUs(fit, -95, 38)
    const xs = (lines.get(50) ?? []).filter((_, i) => i % 2 === 0)
    const middle = xs.slice(Math.floor(xs.length * 0.25), Math.floor(xs.length * 0.75))
    expect(middle.every((x) => Math.abs(x - x50) < 40)).toBe(true)
  })

  it("are absent from a flat field", () => {
    const flat = gradient.map(([lon, lat]): PlaceTemp => [lon, lat, 47])
    expect(isolines(fieldOf(flat, fit, 1600, 1000, { cell: 4 }), 10).size).toBe(0)
  })
})
