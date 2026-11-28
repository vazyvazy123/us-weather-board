import { describe, expect, it } from "vitest"
import { CITIES } from "../src/demo/cities"
import { generate } from "../src/demo/snapshot"
import { bracketPrice, impliedTemperature } from "../src/market/brackets"
import { buildTiles, moneyTotals } from "../src/tiles/cityModel"

// Each city's tile for the day chosen: its ladders against its readings, its rain, your marks and your money.

const s = generate(7)
const today = buildTiles(s, "today")
const tomorrow = buildTiles(s, "tomorrow")

describe("a city's tile", () => {
  it("exists for every city, in order, with both ladders and the rain market of the day chosen", () => {
    expect(today.map((t) => t.id)).toEqual(CITIES.map((c) => c.id))
    for (const t of today) {
      expect([t.high.kind, t.low.kind, t.high.day, t.low.day, t.rain.day]).toEqual(["high", "low", "today", "today", "today"])
    }
    for (const t of tomorrow) expect([t.high.day, t.rain.day]).toEqual(["tomorrow", "tomorrow"])
  })

  it("puts today's ladders against what the station has read so far, and tomorrow's against nothing yet", () => {
    for (const [i, t] of today.entries()) {
      expect(t.high.running).toBe(s.weather[i].high[1])
      expect(t.low.running).toBe(s.weather[i].low[1])
      expect(t.now).toBe(s.weather[i].now[1])
    }
    for (const t of tomorrow) expect([t.high.running, t.low.running]).toEqual([null, null])
  })

  it("carries the forecast for the day and the temperature its prices imply", () => {
    for (const [i, t] of today.entries()) {
      expect(t.high.forecast).toBe(s.weather[i].forecast.today.high)
      const implied = impliedTemperature(t.low.brackets) as number
      expect(t.low.expected).toBeCloseTo(implied, 1)
      expect(t.low.brackets.every((b) => b.p === bracketPrice(b.bid, b.ask))).toBe(true)
    }
  })

  it("hangs each of your positions and orders on its own bracket or rain market", () => {
    const marks = [...today, ...tomorrow].flatMap((t) => [t.high, t.low].flatMap((l) => l.brackets.flatMap((b) => [...b.held, ...b.orders])))
    const rainMarks = [...today, ...tomorrow].flatMap((t) => [...t.rain.held, ...t.rain.orders])
    expect(marks.length + rainMarks.length).toBe(s.positions.length + s.orders.length)
    const p = s.positions.find((x) => x.kind !== "rain")!
    const t = (p.day === "today" ? today : tomorrow).find((x) => x.id === p.cityId)!
    expect(t[p.kind as "high" | "low"].brackets[p.index].held).toContainEqual({ side: p.side, contracts: p.contracts, entryCents: p.entryCents, markCents: p.markCents, pnlCents: p.pnlCents })
  })

  it("sums your money in each city across both days and the rain, the same whichever day is shown", () => {
    const total = moneyTotals(today)
    expect(total.openCents).toBeCloseTo(s.positions.reduce((a, p) => a + p.pnlCents, 0), 9)
    expect(total.costCents).toBe(s.positions.reduce((a, p) => a + p.entryCents * p.contracts, 0))
    expect([total.positions, total.orders, total.settledBets]).toEqual([s.positions.length, s.orders.length, s.settled.length])
    expect(moneyTotals(tomorrow)).toEqual(total)
  })
})
