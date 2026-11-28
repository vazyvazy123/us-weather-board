import { describe, expect, it } from "vitest"
import { generate } from "../src/demo/snapshot"
import { buildTiles } from "../src/tiles/cityModel"
import { bracketWords, centsText, cityWords, dateText, degText, dollarsText, moneyText, quoteText, snapshotText } from "../src/text/words"

// The words and numbers on screen.

describe("numbers in words", () => {
  it("writes money with its sign and a true minus, even within half a cent", () => {
    expect([moneyText(193), moneyText(-480), moneyText(0), moneyText(0.4), moneyText(-0.4), moneyText(12_345)]).toEqual(["+$1.93", "−$4.80", "$0.00", "$0.00", "$0.00", "+$123.45"])
  })

  it("writes an amount at risk to the cent under ten dollars and in whole dollars above", () => {
    expect([dollarsText(312), dollarsText(999), dollarsText(3_640), dollarsText(125_049)]).toEqual(["$3.12", "$9.99", "$36", "$1,250"])
  })

  it("writes degrees to a tenth, cents whole or to a tenth, and a quote with its missing sides", () => {
    expect([degText(64.25), degText(null), centsText(43), centsText(43.5)]).toEqual(["64.3°", "–", "43¢", "43.5¢"])
    expect(quoteText(41, 45)).toBe("Yes 41¢ bid / 45¢ offer")
    expect(quoteText(null, 2)).toBe("Yes no bid / 2¢ offer")
    expect(quoteText(99, null)).toBe("Yes 99¢ bid / no offer")
  })

  it("names a date and the moment shown on the eastern clock", () => {
    expect(dateText("2025-11-15")).toBe("Sat 15 Nov")
    expect(snapshotText(Date.UTC(2025, 10, 15, 20, 31))).toBe("Sat 15 Nov · 3:31 pm EST")
    expect(snapshotText(Date.UTC(2025, 6, 4, 18, 5))).toBe("Fri 4 Jul · 2:05 pm EDT")
  })
})

describe("hover labels", () => {
  const s = generate(7)
  const today = buildTiles(s, "today"), tomorrow = buildTiles(s, "tomorrow")

  it("describe a city today with what has been read so far, and tomorrow without it", () => {
    const words = cityWords(today[0]).split("\n")
    expect(words[0]).toMatch(/^Seattle · \d{1,2}:\d\d (am|pm)$/)
    expect(words.some((l) => l.startsWith("Read so far: high"))).toBe(true)
    expect(words.some((l) => l.startsWith("Market today: high"))).toBe(true)
    expect(cityWords(tomorrow[0]).split("\n").some((l) => l.startsWith("Read so far"))).toBe(false)
  })

  it("describe a bracket with its range, its quote and your marks on it", () => {
    const t = today.find((x) => [...x.high.brackets, ...x.low.brackets].some((b) => b.held.length))!
    const l = t.high.brackets.some((b) => b.held.length) ? t.high : t.low
    const b = l.brackets.find((x) => x.held.length)!
    const words = bracketWords(t, l, b).split("\n")
    expect(words[0]).toContain(`${t.name} ${l.kind} today:`)
    expect(words[1]).toMatch(/^Yes /)
    expect(words.some((w) => w.startsWith("You hold"))).toBe(true)
  })
})
