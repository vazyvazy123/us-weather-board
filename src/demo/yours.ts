// "Your" side of the made-up exchange: about 15 open positions and 15 resting orders on markets picked at random (any
// city, high, low or rain, today or tomorrow, any bracket, Yes or No with even odds, sizes skewed toward small), and the
// bets that settled over the last 7 days. Entries are the market's own price at a random earlier moment, give or take
// a few cents, so profit and loss follow from the prices; nothing is placed by any rule. PURE.
import { bracketHolds, bracketPrice } from "../market/brackets"
import type { City } from "./cities"
import { rainAt, siteOf, temperatureAt, WET, type Scene } from "./climate"
import { smoothstep } from "./geo"
import { addDays, midnightOf } from "./localTime"
import { ladderEdges, normalCdf } from "./markets"
import { rngFor, type Rng } from "./random"
import type { DayChoice, DayKind } from "./weather"

export type Side = "yes" | "no"
export type MarketKind = DayKind | "rain"

/** A market you can trade, as the picker sees it. */
export interface Tradable {
  key: string
  cityId: string
  day: DayChoice
  kind: MarketKind
  /** the bracket's place in its ladder; 0 for a rain market */
  index: number
  bid: number | null
  ask: number | null
  /** the Yes price at an earlier moment, ¢ */
  yesAt: (ms: number) => number
}

export interface Position {
  id: string
  key: string
  cityId: string
  day: DayChoice
  kind: MarketKind
  index: number
  side: Side
  contracts: number
  /** what each contract of the side cost, and what it is worth now, ¢ */
  entryCents: number
  markCents: number
  /** (mark − entry) × contracts, ¢ */
  pnlCents: number
  openedMs: number
}

export interface RestingOrder {
  id: string
  key: string
  cityId: string
  day: DayChoice
  kind: MarketKind
  index: number
  side: Side
  /** a bid to buy the side at this price, ¢; always below the side's best offer, so it rests */
  priceCents: number
  contracts: number
  placedMs: number
}

export interface SettledBet {
  id: string
  cityId: string
  kind: MarketKind
  date: string
  side: Side
  contracts: number
  entryCents: number
  won: boolean
  pnlCents: number
  settledMs: number
}

const HOUR = 3_600_000
const KINDS: ReadonlyArray<readonly [MarketKind, number]> = [["high", 0.45], ["low", 0.45], ["rain", 0.1]]

function kindOf(r: Rng): MarketKind {
  let u = r.next()
  for (const [kind, weight] of KINDS) if ((u -= weight) < 0) return kind
  return "rain"
}

/** 1 to 60 contracts, small sizes likelier (log-uniform). */
const sizeOf = (r: Rng): number => Math.max(1, Math.min(60, Math.round(Math.exp(r.range(0, Math.log(60))))))

/** Yes price → the price of `side`. */
const sideOf = (side: Side, yes: number): number => (side === "yes" ? yes : 100 - yes)

const clampCents = (c: number): number => Math.min(99, Math.max(1, Math.round(c)))

/** A random market among `byKey`: a random city, kind and day, and a random bracket of its ladder. A market all but
 *  decided (under 3¢ or over 97¢) is passed over three times in four, as people mostly trade markets still in play. */
function pickMarket(r: Rng, cities: readonly City[], byKey: ReadonlyMap<string, Tradable>): Tradable | null {
  const city = r.pick(cities), kind = kindOf(r), day: DayChoice = r.chance(0.5) ? "today" : "tomorrow"
  const key = kind === "rain" ? `${city.id}/${day}/rain` : `${city.id}/${day}/${kind}/${r.int(0, 7)}`
  const m = byKey.get(key)
  if (!m) return null
  const p = bracketPrice(m.bid, m.ask)
  const decided = p == null || p < 3 || p > 97
  return decided && r.next() < 0.75 ? null : m
}

export function yourPositions(seed: number, atMs: number, cities: readonly City[], markets: readonly Tradable[], count = 15): Position[] {
  const r = rngFor(seed, "positions")
  const byKey = new Map(markets.map((m) => [m.key, m]))
  const out: Position[] = []
  for (let tries = 0; out.length < count && tries < 1000; tries++) {
    const m = pickMarket(r, cities, byKey)
    const now = m ? bracketPrice(m.bid, m.ask) : null
    if (!m || now == null || out.some((p) => p.key === m.key)) continue
    const side: Side = r.chance(0.5) ? "yes" : "no"
    const openedMs = atMs - r.range(0.5, 30) * HOUR
    const entryCents = clampCents(sideOf(side, m.yesAt(openedMs)) + 2.5 * r.normal())
    const contracts = sizeOf(r), markCents = sideOf(side, now)
    out.push({ id: `p${out.length + 1}`, key: m.key, cityId: m.cityId, day: m.day, kind: m.kind, index: m.index, side, contracts, entryCents, markCents, pnlCents: (markCents - entryCents) * contracts, openedMs })
  }
  return out
}

export function yourOrders(seed: number, atMs: number, cities: readonly City[], markets: readonly Tradable[], count = 15): RestingOrder[] {
  const r = rngFor(seed, "orders")
  const byKey = new Map(markets.map((m) => [m.key, m]))
  const out: RestingOrder[] = []
  for (let tries = 0; out.length < count && tries < 1000; tries++) {
    const m = pickMarket(r, cities, byKey)
    if (!m) continue
    const side: Side = r.chance(0.5) ? "yes" : "no"
    if (out.some((o) => o.key === m.key && o.side === side)) continue
    // the side's best offer: Yes is offered at the Yes ask; No at 100 less the Yes bid
    const offer = side === "yes" ? m.ask ?? 100 : m.bid != null ? 100 - m.bid : 100
    if (offer <= 1) continue
    const priceCents = Math.max(1, Math.min(99, Math.ceil(offer) - r.int(1, 12)))
    if (priceCents >= offer) continue
    out.push({ id: `o${out.length + 1}`, key: m.key, cityId: m.cityId, day: m.day, kind: m.kind, index: m.index, side, priceCents, contracts: sizeOf(r), placedMs: atMs - r.range(0.1, 20) * HOUR })
  }
  return out
}

/** The bets that settled over the 7 days before the moment shown, each priced and settled against that day's weather. */
export function yourSettled(scene: Scene, cities: readonly City[], todayOf: (city: City) => string): SettledBet[] {
  const r = rngFor(scene.seed, "settled")
  const count = r.int(16, 24), out: SettledBet[] = []
  for (let i = 0; i < count; i++) {
    const city = r.pick(cities), kind = kindOf(r), side: Side = r.chance(0.5) ? "yes" : "no", contracts = sizeOf(r)
    const date = addDays(todayOf(city), -r.int(1, 7))
    const start = midnightOf(date, city.tz), end = midnightOf(date, city.tz, 1)
    const site = siteOf(city.lon, city.lat)
    let hi = -Infinity, lo = Infinity, wettest = 0
    for (let ms = start; ms < end; ms += HOUR) {
      const rain = rainAt(scene, site, ms), f = temperatureAt(scene, site, ms, rain)
      hi = Math.max(hi, f); lo = Math.min(lo, f); wettest = Math.max(wettest, rain)
    }
    let yes: number, yesWon: boolean
    if (kind === "rain") {
      yesWon = wettest >= WET
      yes = 100 * Math.min(0.97, Math.max(0.03, 0.08 + 0.84 * smoothstep(0.12, 0.55, wettest) + 0.15 * r.normal()))
    } else {
      const actual = Math.round((kind === "high" ? hi : lo) + (kind === "high" ? 0.3 : -0.3))
      const forecast = (kind === "high" ? hi : lo) + 2.2 * r.normal()
      const [bLo, bHi] = ladderEdges(Math.round(forecast))[r.int(0, 7)]
      const chance = normalCdf(((bHi == null ? Infinity : bHi + 0.5) - forecast) / 2.6) - normalCdf(((bLo == null ? -Infinity : bLo - 0.5) - forecast) / 2.6)
      yes = 100 * chance + 3 * r.normal()
      yesWon = bracketHolds({ lo: bLo, hi: bHi }, actual)
    }
    const entryCents = clampCents(sideOf(side, yes))
    const won = side === "yes" ? yesWon : !yesWon
    const settledMs = Math.min(end + r.range(1, 6) * HOUR, scene.atMs - 60_000)
    out.push({ id: `s${i + 1}`, cityId: city.id, kind, date, side, contracts, entryCents, won, pnlCents: ((won ? 100 : 0) - entryCents) * contracts, settledMs })
  }
  return out
}
