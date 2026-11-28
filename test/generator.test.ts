import { describe, expect, it } from "vitest"
import { CITIES } from "../src/demo/cities"
import { siteOf, temperatureAt } from "../src/demo/climate"
import { BRACKETS } from "../src/demo/markets"
import { generate, priceOf } from "../src/demo/snapshot"
import { stationLand } from "../src/demo/stations"
import { PATH_HOURS, READING_MS, SENSOR_NOISE_F } from "../src/demo/weather"
import { isLand } from "../src/map/landMask"
import { projectUs } from "../src/map/usMap"
import { bracketPrice, impliedTemperature } from "../src/market/brackets"

// The generator's promises: the same seed gives the same world; readings agree with the field; prices are cents 1–99
// that add up to about 100¢ and lean onto what has been read; your book is random and its money follows from the
// prices.

const s = generate(7)
const t = generate(11)
const both = [s, t]

describe("the generator", () => {
  it("is deterministic: the same seed gives the same snapshot", () => {
    expect(generate(7)).toEqual(s)
  })

  it("gives a different world for a different seed", () => {
    expect(t.atMs).not.toBe(s.atMs)
    expect(t.stations.slice(30, 40)).not.toEqual(s.stations.slice(30, 40))
  })

  it("puts about 300 stations on land, one at each city's centre", () => {
    for (const snap of both) {
      expect(snap.stations).toHaveLength(300)
      for (const c of CITIES) expect(snap.stations.find((x) => x.cityId === c.id)).toMatchObject({ lon: c.lon, lat: c.lat })
      for (const st of snap.stations.filter((x) => !x.cityId)) expect(isLand(stationLand(), ...projectUs(st.lon, st.lat))).toBe(true)
    }
  })

  it("spreads the stations evenly: no two closer than a fraction of the average spacing", () => {
    const pts = s.stations.map((x) => projectUs(x.lon, x.lat))
    let nearest = Infinity
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) nearest = Math.min(nearest, Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]))
    // about 380 000 square units of land for 300 stations: a spacing of about 35 units
    expect(nearest).toBeGreaterThan(8)
  })

  it("reads the field: every station's reading is the field there, give or take its sensor noise", () => {
    for (const snap of both) {
      for (const st of snap.stations) {
        const field = temperatureAt(snap.scene, siteOf(st.lon, st.lat), snap.readingMs)
        expect(Math.abs(st.now - field)).toBeLessThanOrEqual(SENSOR_NOISE_F + 0.06)
      }
    }
  })

  it("keeps 30 hours of readings every 20 minutes for each city, the last one being now", () => {
    for (const w of s.weather) {
      expect(w.path).toHaveLength(PATH_HOURS * 3 + 1)
      expect(w.path.every(([ms], i) => i === 0 || ms - w.path[i - 1][0] === READING_MS)).toBe(true)
      expect(w.now).toEqual(w.path[w.path.length - 1])
      expect(w.now[0]).toBe(s.readingMs)
    }
  })

  it("has the running high at or above the running low, each the extreme of the readings since local midnight", () => {
    for (const snap of both) {
      for (const w of snap.weather) {
        const since = w.path.filter(([ms]) => ms >= w.today.startMs).map(([, f]) => f)
        expect(w.high[1]).toBeGreaterThanOrEqual(w.low[1])
        expect(w.high[1]).toBe(Math.max(...since))
        expect(w.low[1]).toBe(Math.min(...since))
        for (const [ms] of [w.high, w.low]) {
          expect(ms).toBeGreaterThanOrEqual(w.today.startMs)
          expect(ms).toBeLessThanOrEqual(snap.atMs)
        }
        expect(w.now[1]).toBeLessThanOrEqual(w.high[1])
        expect(w.now[1]).toBeGreaterThanOrEqual(w.low[1])
      }
    }
  })

  it("forecasts a high above the low for today and tomorrow", () => {
    for (const w of s.weather) for (const day of ["today", "tomorrow"] as const) expect(w.forecast[day].high).toBeGreaterThan(w.forecast[day].low)
  })

  it("says it rained today wherever it is raining now", () => {
    for (const snap of both) for (const w of snap.weather) if (w.wet) expect(w.rainedToday).toBe(true)
  })
})

describe("the markets", () => {
  it("lists a high and a low ladder for today and tomorrow, and a rain market for each day, in every city", () => {
    expect(s.ladders).toHaveLength(CITIES.length * 4)
    expect(s.rain).toHaveLength(CITIES.length * 2)
  })

  it("builds each ladder from six 2° brackets between two open tails, centred near the forecast", () => {
    for (const l of s.ladders) {
      const b = l.brackets
      expect(b).toHaveLength(BRACKETS + 2)
      expect(b[0].lo).toBeNull()
      expect(b[b.length - 1].hi).toBeNull()
      for (let k = 1; k < b.length; k++) expect(b[k].lo).toBe((k === 1 ? (b[0].hi as number) : (b[k - 1].hi as number)) + 1)
      for (let k = 1; k <= BRACKETS; k++) expect((b[k].hi as number) - (b[k].lo as number)).toBe(1)
      const w = s.weather.find((x) => x.cityId === l.cityId)!
      const centre = (b[1].lo as number) + BRACKETS
      expect(Math.abs(centre - w.forecast[l.day][l.kind])).toBeLessThanOrEqual(3)
    }
  })

  it("quotes every price in cents from 1 to 99, each bid below its offer", () => {
    for (const snap of both) {
      for (const q of [...snap.ladders.flatMap((l) => l.brackets), ...snap.rain]) {
        for (const p of [q.bid, q.ask]) if (p != null) { expect(p).toBeGreaterThanOrEqual(1); expect(p).toBeLessThanOrEqual(99) }
        if (q.bid != null && q.ask != null) expect(q.bid).toBeLessThan(q.ask)
      }
    }
  })

  it("prices each ladder so its brackets' mids add up to about 100¢", () => {
    for (const snap of both) {
      for (const l of snap.ladders) {
        const sum = l.brackets.reduce((a, b) => a + (bracketPrice(b.bid, b.ask) ?? 0), 0)
        expect(Math.abs(sum - 100)).toBeLessThanOrEqual(3)
      }
    }
  })

  it("leans onto the reading so far: today's brackets wholly below the running high, or above the running low, are worth almost nothing", () => {
    for (const snap of both) {
      for (const l of snap.ladders.filter((x) => x.day === "today")) {
        const w = snap.weather.find((x) => x.cityId === l.cityId)!
        for (const b of l.brackets) {
          const p = bracketPrice(b.bid, b.ask) ?? 0
          if (l.kind === "high" && b.hi != null && b.hi + 0.5 <= w.high[1]) expect(p).toBeLessThanOrEqual(1)
          if (l.kind === "low" && b.lo != null && b.lo - 0.5 > w.low[1]) expect(p).toBeLessThanOrEqual(1)
        }
      }
    }
  })

  it("ends each ladder's history of implied temperatures at the ladder's implied temperature now", () => {
    for (const l of s.ladders) {
      const last = l.expected[l.expected.length - 1]
      expect(last[0]).toBe(s.atMs)
      expect(last[1]).toBeCloseTo(impliedTemperature(l.brackets) as number, 1)
      expect(l.expected.every(([ms]) => ms >= s.readingMs - PATH_HOURS * 3_600_000 && ms <= s.atMs)).toBe(true)
    }
  })

  it("prices rain all but certain where it has rained today", () => {
    for (const snap of both) {
      for (const m of snap.rain.filter((x) => x.day === "today")) {
        const w = snap.weather.find((x) => x.cityId === m.cityId)!
        expect(m.rained).toBe(w.rainedToday)
        if (m.rained) expect(m.bid).toBe(99)
      }
    }
  })
})

describe("your book", () => {
  it("holds about 15 positions and 15 resting orders", () => {
    for (const snap of both) {
      expect(snap.positions.length).toBe(15)
      expect(snap.orders.length).toBe(15)
    }
  })

  it("marks each position at its side's price now, with P&L of (mark − entry) × contracts", () => {
    for (const snap of both) {
      for (const p of snap.positions) {
        const yes = priceOf(snap, p.key) as number
        expect(p.markCents).toBeCloseTo(p.side === "yes" ? yes : 100 - yes, 9)
        expect(p.pnlCents).toBeCloseTo((p.markCents - p.entryCents) * p.contracts, 9)
        expect(p.entryCents).toBeGreaterThanOrEqual(1)
        expect(p.entryCents).toBeLessThanOrEqual(99)
        expect(p.openedMs).toBeLessThan(snap.atMs)
      }
    }
  })

  it("rests every order below its side's best offer, so none would trade at once", () => {
    for (const snap of both) {
      const quote = new Map([...snap.ladders.flatMap((l) => l.brackets), ...snap.rain].map((q) => [q.key, q]))
      for (const o of snap.orders) {
        const q = quote.get(o.key)!
        if (o.side === "yes" && q.ask != null) expect(o.priceCents).toBeLessThan(q.ask)
        if (o.side === "no" && q.bid != null) expect(o.priceCents).toBeLessThan(100 - q.bid)
        expect(o.priceCents).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it("takes Yes and No about equally often, across cities and markets, with no pattern by side", () => {
    const books = Array.from({ length: 12 }, (_, i) => generate(100 + i))
    const sides = books.flatMap((b) => [...b.positions, ...b.orders].map((x) => x.side))
    const yes = sides.filter((x) => x === "yes").length / sides.length
    expect(yes).toBeGreaterThan(0.38)
    expect(yes).toBeLessThan(0.62)
    expect(new Set(books.flatMap((b) => b.positions.map((p) => p.cityId))).size).toBeGreaterThan(18)
    expect(new Set(books.flatMap((b) => b.positions.map((p) => p.kind))).size).toBe(3)
  }, 30_000)

  it("settles last week's bets at 100¢ or nothing, before the moment shown", () => {
    for (const b of s.settled) {
      expect(b.pnlCents).toBe(((b.won ? 100 : 0) - b.entryCents) * b.contracts)
      expect(b.settledMs).toBeLessThan(s.atMs)
      expect(b.settledMs).toBeGreaterThan(s.atMs - 8 * 86_400_000)
    }
  })
})
