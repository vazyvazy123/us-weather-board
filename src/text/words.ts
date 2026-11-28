// The words and numbers on screen: money, degrees, prices, the snapshot's time, and the hover labels of a city, a
// bracket and the rain market. PURE.
import { clockText } from "../demo/localTime"
import { rangeText } from "../market/brackets"
import type { CityTile, HeldMark, OrderMark, TileBracket, TileLadder } from "../tiles/cityModel"

/** "+$1.93", "−$4.80", "$0.00" (a true minus sign). */
export const moneyText = (cents: number): string => `${cents > 0.5 ? "+" : cents < -0.5 ? "−" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`

/** An amount at risk: "$4.20" under ten dollars, whole dollars from there ("$36", "$1,250"). */
export const dollarsText = (cents: number): string =>
  Math.abs(cents) < 1000 ? `$${(cents / 100).toFixed(2)}` : `$${Math.round(cents / 100).toLocaleString("en-US")}`

/** "64.3°" (to a tenth), "–" for none. */
export const degText = (f: number | null | undefined): string => (f == null ? "–" : `${f.toFixed(1)}°`)

/** "64°" (whole). */
export const wholeDeg = (f: number): string => `${Math.round(f)}°`

/** "43¢", "43.5¢". */
export const centsText = (c: number): string => `${Number.isInteger(c) ? c : c.toFixed(1)}¢`

/** "Yes 41¢ bid / 45¢ offer", with "no bid" / "no offer" for a missing side. */
export const quoteText = (bid: number | null, ask: number | null): string =>
  `Yes ${bid != null ? `${centsText(bid)} bid` : "no bid"} / ${ask != null ? `${centsText(ask)} offer` : "no offer"}`

export const sideWord = (side: "yes" | "no"): string => (side === "yes" ? "Yes" : "No")

export const heldText = (m: HeldMark): string => `You hold ${sideWord(m.side)} ×${m.contracts} at ${centsText(m.entryCents)}, now ${centsText(m.markCents)} · ${moneyText(m.pnlCents)}`
export const orderText = (o: OrderMark): string => `Your bid: ${sideWord(o.side)} ×${o.contracts} at ${centsText(o.priceCents)}`

const DAY_WORD = { today: "today", tomorrow: "tomorrow" } as const

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" })

/** A local date (YYYY-MM-DD) in words: "Sat 15 Nov". */
export function dateText(date: string): string {
  const [y, m, d] = date.split("-").map(Number)
  return DATE_FORMAT.format(Date.UTC(y, m - 1, d)).replace(",", "")
}

/** "Tue 14 Oct · 3:42 pm EDT": the moment shown, on the eastern clock. */
export function snapshotText(ms: number): string {
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", weekday: "short", day: "numeric", month: "short" }).format(ms)
  const zone = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "short" }).formatToParts(ms).find((p) => p.type === "timeZoneName")?.value ?? "ET"
  return `${date.replace(",", "")} · ${clockText(ms, "America/New_York")} ${zone}`
}

/** The rain market in a few words: "raining now · rain today 64¢". */
export function rainWords(t: CityTile): string {
  const state = t.wet ? "raining now" : t.rainedToday ? "rained today" : "dry now"
  const price = t.rain.p == null ? "no price" : centsText(t.rain.p)
  return `${state} · rain ${DAY_WORD[t.rain.day]} ${price}`
}

/** A city's hover label. */
export function cityWords(t: CityTile): string {
  const today = t.high.day === "today"
  const lines = [`${t.name} · ${clockText(t.nowAtMs, t.tz)}`, `Now ${degText(t.now)} · ${rainWords(t)}`]
  if (today) lines.push(`Read so far: high ${degText(t.high.running)} · low ${degText(t.low.running)}`)
  lines.push(`Market ${DAY_WORD[t.high.day]}: high ${degText(t.high.expected)} · low ${degText(t.low.expected)}`)
  lines.push(`Forecast ${DAY_WORD[t.high.day]}: high ${wholeDeg(t.high.forecast)} · low ${wholeDeg(t.low.forecast)}`)
  if (t.positions || t.orders) lines.push(`You: ${moneyText(t.openCents)} now on ${dollarsText(t.costCents)} · ${t.positions} held · ${t.orders} resting`)
  if (t.settledBets) lines.push(`Last 7 days: ${moneyText(t.settledCents)} on ${t.settledBets} settled`)
  return lines.join("\n")
}

/** A bracket's hover label. */
export function bracketWords(t: CityTile, l: TileLadder, b: TileBracket): string {
  const lines = [`${t.name} ${l.kind} ${DAY_WORD[l.day]}: ${rangeText(b)}`, quoteText(b.bid, b.ask)]
  if (b.p != null) lines.push(`Price ${centsText(b.p)}: the market's chance it settles Yes`)
  for (const m of b.held) lines.push(heldText(m))
  for (const o of b.orders) lines.push(orderText(o))
  return lines.join("\n")
}
