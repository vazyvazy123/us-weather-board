import { describe, expect, it } from "vitest"
import { addDays, clockText, localDate, localMidnight, midnightOf, offsetMinutes } from "../src/demo/localTime"
import { chartFrame, endLabels, type DayChartInput } from "../src/panel/dayChart"

// Local time in each city's zone, and the city panel's chart frame built on it.

describe("local time", () => {
  it("reads each zone's offset, daylight time included, and Arizona without it", () => {
    expect(offsetMinutes(Date.UTC(2025, 0, 15, 12), "America/New_York")).toBe(-300)
    expect(offsetMinutes(Date.UTC(2025, 6, 15, 12), "America/New_York")).toBe(-240)
    expect(offsetMinutes(Date.UTC(2025, 6, 15, 12), "America/Phoenix")).toBe(-420)
  })

  it("finds the local date and the midnight that began it", () => {
    const ms = Date.UTC(2025, 10, 15, 3, 30)
    expect(localDate(ms, "America/Chicago")).toBe("2025-11-14")
    expect(localMidnight(ms, "America/Chicago")).toBe(Date.UTC(2025, 10, 14, 6))
    expect(addDays("2025-12-31", 1)).toBe("2026-01-01")
  })

  it("counts a clock-change day right: 23 hours in spring, 25 in autumn", () => {
    expect(midnightOf("2025-03-09", "America/New_York", 1) - midnightOf("2025-03-09", "America/New_York")).toBe(23 * 3_600_000)
    expect(midnightOf("2025-11-02", "America/New_York", 1) - midnightOf("2025-11-02", "America/New_York")).toBe(25 * 3_600_000)
  })

  it("writes clock times in a city's zone", () => {
    expect(clockText(Date.UTC(2025, 10, 15, 20, 31), "America/New_York")).toBe("3:31 pm")
    expect(clockText(Date.UTC(2025, 10, 15, 20, 31), "America/Los_Angeles")).toBe("12:31 pm")
  })
})

describe("the city panel's chart", () => {
  const atMs = Date.UTC(2025, 10, 15, 20, 31), tz = "America/Chicago"
  const start = midnightOf("2025-11-15", tz), end = midnightOf("2025-11-15", tz, 1)
  const path: Array<[number, number]> = Array.from({ length: 91 }, (_, i) => [atMs - (90 - i) * 1_200_000, 40 + 8 * Math.sin(i / 14)])
  const input: DayChartInput = {
    tz, atMs, path, dayStartMs: start, dayEndMs: end, high: [atMs - 3_600_000, 47.5], low: [start + 6 * 3_600_000, 33.2],
    forecast: { high: 48, low: 30 }, expectedHigh: [[atMs - 3_600_000, 47.9], [atMs, 48.1]], expectedLow: [[atMs - 3_600_000, 30.4], [atMs, 30.6]],
  }
  const f = chartFrame(input, 320, 200)

  it("runs from 30 hours ago to the end of the day shown, over every value it draws", () => {
    expect([f.t0, f.t1]).toEqual([atMs - 30 * 3_600_000, end])
    expect(f.lo).toBeLessThanOrEqual(30)
    expect(f.hi).toBeGreaterThanOrEqual(48.1)
    expect(f.ticks.every((t, i) => i === 0 || t - f.ticks[i - 1] === f.ticks[1] - f.ticks[0])).toBe(true)
  })

  it("marks the local midnights inside it, with the day each begins", () => {
    expect(f.midnights).toEqual([{ ms: start, label: "Sat" }])
  })

  it("keeps its end labels a line apart", () => {
    const ys = endLabels(input, f).map((l) => l.y)
    for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(13)
  })
})
