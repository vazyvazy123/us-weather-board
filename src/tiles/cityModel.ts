// Each city as the tiles, the map and the city panel show it, for the day chosen: its high and low ladders (each
// bracket's prices and the temperature they imply), against what its station has read so far that day and the
// forecast; its rain market and whether it is wet now; your positions and resting orders on its markets; and your money
// in the city. PURE.
import { CITIES } from "../demo/cities"
import type { Ladder } from "../demo/markets"
import type { Snapshot } from "../demo/snapshot"
import type { CityWeather, DayChoice, DayKind, Reading } from "../demo/weather"
import type { Position, RestingOrder, Side } from "../demo/yours"
import { bracketPrice, impliedTemperature, type Quote } from "../market/brackets"

export interface HeldMark { side: Side; contracts: number; entryCents: number; markCents: number; pnlCents: number }
export interface OrderMark { side: Side; priceCents: number; contracts: number }

export interface TileBracket extends Quote {
  key: string
  index: number
  /** the market's price for it, ¢ (bracketPrice); null with no quotes */
  p: number | null
  held: HeldMark[]
  orders: OrderMark[]
}

export interface TileLadder {
  key: string
  kind: DayKind
  day: DayChoice
  date: string
  brackets: TileBracket[]
  /** the temperature the ladder implies now, to a tenth; null without prices */
  expected: number | null
  /** the implied temperature over the last 30 hours */
  expectedPath: readonly Reading[]
  /** what the station has read so far that day (its high or its low) and when; null for a day not begun */
  running: number | null
  runningAtMs: number | null
  forecast: number
}

export interface RainMark {
  key: string
  day: DayChoice
  bid: number | null
  ask: number | null
  p: number | null
  /** it has rained there today: the market is all but settled Yes */
  rained: boolean
  held: HeldMark[]
  orders: OrderMark[]
}

export interface CityTile {
  id: string
  name: string
  lat: number
  lon: number
  tz: string
  /** the newest reading and when it was taken */
  now: number
  nowAtMs: number
  wet: boolean
  rainedToday: boolean
  high: TileLadder
  low: TileLadder
  rain: RainMark
  weather: CityWeather
  /** your open positions in the city, any market or day: their money now (P&L) and their cost */
  openCents: number
  costCents: number
  positions: number
  orders: number
  /** your bets in the city settled over the last 7 days, and their result */
  settledCents: number
  settledBets: number
}

const heldOf = (p: Position): HeldMark => ({ side: p.side, contracts: p.contracts, entryCents: p.entryCents, markCents: p.markCents, pnlCents: p.pnlCents })
const orderOf = (o: RestingOrder): OrderMark => ({ side: o.side, priceCents: o.priceCents, contracts: o.contracts })

function group<T extends { key: string }, U>(items: readonly T[], map: (t: T) => U): Map<string, U[]> {
  const out = new Map<string, U[]>()
  for (const item of items) {
    const list = out.get(item.key)
    if (list) list.push(map(item))
    else out.set(item.key, [map(item)])
  }
  return out
}

function tileLadder(l: Ladder, w: CityWeather, held: Map<string, HeldMark[]>, orders: Map<string, OrderMark[]>): TileLadder {
  const brackets = l.brackets.map((b): TileBracket => ({
    key: b.key, index: b.index, lo: b.lo, hi: b.hi, bid: b.bid, ask: b.ask, p: bracketPrice(b.bid, b.ask),
    held: held.get(b.key) ?? [], orders: orders.get(b.key) ?? [],
  }))
  const implied = impliedTemperature(brackets)
  const today = l.day === "today", reading = l.kind === "high" ? w.high : w.low
  return {
    key: l.key, kind: l.kind, day: l.day, date: l.date, brackets, expectedPath: l.expected,
    expected: implied == null ? null : Math.round(implied * 10) / 10,
    running: today ? reading[1] : null, runningAtMs: today ? reading[0] : null,
    forecast: w.forecast[l.day][l.kind],
  }
}

/** Every city's tile for the day chosen, in the order of CITIES. */
export function buildTiles(s: Snapshot, day: DayChoice): CityTile[] {
  const held = group(s.positions, heldOf), orders = group(s.orders, orderOf)
  const ladders = new Map(s.ladders.map((l) => [l.key, l]))
  return CITIES.map((c, i): CityTile => {
    const w = s.weather[i]
    const rain = s.rain.find((m) => m.cityId === c.id && m.day === day)
    if (!rain) throw new Error(`no rain market for ${c.id} ${day}`)
    const mine = s.positions.filter((p) => p.cityId === c.id), settled = s.settled.filter((b) => b.cityId === c.id)
    const ladder = (kind: DayKind): TileLadder => {
      const l = ladders.get(`${c.id}/${day}/${kind}`)
      if (!l) throw new Error(`no ${kind} ladder for ${c.id} ${day}`)
      return tileLadder(l, w, held, orders)
    }
    return {
      id: c.id, name: c.name, lat: c.lat, lon: c.lon, tz: c.tz, now: w.now[1], nowAtMs: w.now[0], wet: w.wet, rainedToday: w.rainedToday,
      high: ladder("high"), low: ladder("low"), weather: w,
      rain: { key: rain.key, day, bid: rain.bid, ask: rain.ask, p: bracketPrice(rain.bid, rain.ask), rained: rain.rained, held: held.get(rain.key) ?? [], orders: orders.get(rain.key) ?? [] },
      openCents: mine.reduce((a, p) => a + p.pnlCents, 0),
      costCents: mine.reduce((a, p) => a + p.entryCents * p.contracts, 0),
      positions: mine.length,
      orders: s.orders.filter((o) => o.cityId === c.id).length,
      settledCents: settled.reduce((a, b) => a + b.pnlCents, 0),
      settledBets: settled.length,
    }
  })
}

/** Your money across every city: open P&L, cost at risk, counts, and the last 7 days' settled result. */
export function moneyTotals(tiles: readonly CityTile[]): { openCents: number; costCents: number; positions: number; orders: number; settledCents: number; settledBets: number } {
  return tiles.reduce((t, c) => ({
    openCents: t.openCents + c.openCents, costCents: t.costCents + c.costCents, positions: t.positions + c.positions,
    orders: t.orders + c.orders, settledCents: t.settledCents + c.settledCents, settledBets: t.settledBets + c.settledBets,
  }), { openCents: 0, costCents: 0, positions: 0, orders: 0, settledCents: 0, settledBets: 0 })
}
