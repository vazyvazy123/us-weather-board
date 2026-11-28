import { describe, expect, it } from "vitest"
import { bracketHolds, bracketPrice, bracketSpan, impliedTemperature, rangeText, type Quote } from "../src/market/brackets"

// A bracket's price and span, and the temperature a ladder of brackets implies.

/** A ladder whose brackets around 60–61° carry the given mids, quoted a cent either side. */
function ladder(mids: readonly number[]): Quote[] {
  const edges: Array<[number | null, number | null]> = [[null, 55], [56, 57], [58, 59], [60, 61], [62, 63], [64, 65], [66, null]]
  return edges.map(([lo, hi], k) => ({ lo, hi, bid: mids[k] > 1 ? mids[k] - 1 : null, ask: mids[k] > 1 ? mids[k] + 1 : mids[k] > 0 ? 2 * mids[k] : null }))
}

describe("a bracket's price", () => {
  it("is the middle of its bid and offer, its bid alone, half its offer alone, or nothing", () => {
    expect([bracketPrice(40, 46), bracketPrice(30, null), bracketPrice(null, 4), bracketPrice(null, null)]).toEqual([43, 30, 2, null])
  })

  it("covers whole degrees: 64° to 65° spans 63.5 to 65.5, and a tail is counted two degrees wide", () => {
    expect(bracketSpan({ lo: 64, hi: 65 })).toEqual([63.5, 65.5])
    expect(bracketSpan({ lo: null, hi: 55 })).toEqual([53.5, 55.5])
    expect(bracketSpan({ lo: 66, hi: null })).toEqual([65.5, 67.5])
  })

  it("settles on the whole-degree reading", () => {
    expect(bracketHolds({ lo: 64, hi: 65 }, 63.5)).toBe(true)
    expect(bracketHolds({ lo: 64, hi: 65 }, 65.4)).toBe(true)
    expect(bracketHolds({ lo: 64, hi: 65 }, 65.5)).toBe(false)
    expect(bracketHolds({ lo: null, hi: 55 }, 20)).toBe(true)
    expect(bracketHolds({ lo: 66, hi: null }, 65.2)).toBe(false)
  })

  it("is named in words", () => {
    expect([rangeText({ lo: null, hi: 55 }), rangeText({ lo: 56, hi: 57 }), rangeText({ lo: 66, hi: null })]).toEqual(["55° or below", "56° to 57°", "66° or above"])
  })
})

describe("the implied temperature", () => {
  it("sits at the centre of a symmetric ladder", () => {
    expect(impliedTemperature(ladder([2, 8, 20, 40, 20, 8, 2]))).toBeCloseTo(60.5, 6)
  })

  it("sits in the middle of the one bracket that holds all the money", () => {
    expect(impliedTemperature(ladder([0, 0, 0, 0, 0, 98, 0]))).toBeCloseTo(64.5, 6)
  })

  it("is the point with half the probability below it, spread evenly through each bracket", () => {
    // 40 below 60°, then 40 in 60–61: half is reached a quarter of the way into 59.5..61.5
    expect(impliedTemperature(ladder([0, 10, 30, 40, 20, 0, 0]))).toBeCloseTo(59.5 + 0.25 * 2, 6)
  })

  it("rises when the money moves to warmer brackets", () => {
    const cool = impliedTemperature(ladder([5, 20, 40, 25, 8, 2, 0])) as number
    const warm = impliedTemperature(ladder([0, 2, 8, 25, 40, 20, 5])) as number
    expect(warm).toBeGreaterThan(cool + 3)
  })

  it("leaves out brackets without a price, and is null for a ladder with none", () => {
    const quiet = ladder([2, 8, 20, 40, 20, 8, 2]).map((q, k) => (k === 0 ? { ...q, bid: null, ask: null } : q))
    expect(impliedTemperature(quiet)).not.toBeNull()
    expect(impliedTemperature(ladder([0, 0, 0, 0, 0, 0, 0]))).toBeNull()
    expect(impliedTemperature([])).toBeNull()
  })
})
