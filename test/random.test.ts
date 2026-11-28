import { describe, expect, it } from "vitest"
import { dayShape, frontFrame, sceneFor, siteOf, temperatureAt } from "../src/demo/climate"
import { fbm2, noise1, noise2 } from "../src/demo/noise"
import { hashString, rngFor } from "../src/demo/random"

// The generator's raw materials: seeded randomness, smooth noise, and the weather model's daily cycle and front.

describe("seeded randomness", () => {
  it("repeats for the same seed and stream, and differs between streams", () => {
    const a = rngFor(7, "stations"), b = rngFor(7, "stations"), c = rngFor(7, "orders")
    const xs = Array.from({ length: 5 }, () => a.next())
    expect(Array.from({ length: 5 }, () => b.next())).toEqual(xs)
    expect(Array.from({ length: 5 }, () => c.next())).not.toEqual(xs)
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true)
    expect(hashString("denver")).toBe(hashString("denver"))
  })

  it("draws whole numbers within their bounds and normals centred on zero", () => {
    const r = rngFor(3, "test")
    const ints = Array.from({ length: 500 }, () => r.int(1, 6))
    expect(Math.min(...ints)).toBe(1)
    expect(Math.max(...ints)).toBe(6)
    const normals = Array.from({ length: 2000 }, () => r.normal())
    expect(Math.abs(normals.reduce((a, x) => a + x, 0) / normals.length)).toBeLessThan(0.1)
  })
})

describe("smooth noise", () => {
  it("is zero on its lattice, bounded, and continuous between", () => {
    expect(noise2(3, 4, 11)).toBeCloseTo(0, 12)
    const xs = Array.from({ length: 400 }, (_, i) => fbm2(i * 0.037, i * 0.021, 5))
    expect(Math.max(...xs.map(Math.abs))).toBeLessThan(1.5)
    expect(Math.abs(noise1(2.5001, 9) - noise1(2.5, 9))).toBeLessThan(0.01)
  })
})

describe("the weather model", () => {
  it("is coolest near sunrise and warmest mid-afternoon", () => {
    const hours = Array.from({ length: 96 }, (_, i) => i / 4)
    const shape = hours.map((h) => dayShape(h, 0))
    expect(hours[shape.indexOf(Math.min(...shape))]).toBeCloseTo(6.25, 0)
    expect(hours[shape.indexOf(Math.max(...shape))]).toBe(15)
    expect(Math.min(...shape)).toBeCloseTo(-0.5, 2)
    expect(Math.max(...shape)).toBeCloseTo(0.5, 6)
  })

  it("moves the front along its direction: a place ahead of it now is behind it a day later", () => {
    const scene = sceneFor(7)
    const { front } = scene
    const lon = front.lon0 + 2 * front.nx, lat = front.lat0 + 2 * front.ny * 0.7
    expect(frontFrame(front, scene.atMs, lon, lat, scene.atMs).ahead).toBeGreaterThan(0)
    expect(frontFrame(front, scene.atMs, lon, lat, scene.atMs + 24 * 3_600_000).ahead).toBeLessThan(0)
  })

  it("is warmer in Miami than in Minneapolis on any day of the year", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const scene = sceneFor(seed)
      expect(temperatureAt(scene, siteOf(-80.19, 25.76), scene.atMs)).toBeGreaterThan(temperatureAt(scene, siteOf(-93.27, 44.98), scene.atMs))
    }
  })
})
