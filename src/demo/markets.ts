// The made-up exchange's weather markets for each city: a high ladder and a low ladder for today and for tomorrow (six
// 2° brackets around the forecast and two open tails), and a rain market for each day.
//
// How a ladder is priced at a moment τ: the day's final high is the larger of what the station has read so far and the
// warmest still to come (for a low, the smaller and the coldest). The market's view of what is to come is a normal
// distribution around the truth, off by an error that wanders slowly, and narrower the less of the day is left. So
// prices sit near the forecast while the day is ahead, and lean onto the running value as the day wears on. The
// probabilities are rounded to half cents that sum to exactly 100¢, then quoted as a bid and an offer around each.
// PURE.
import { impliedTemperature, type Quote } from "../market/brackets"
import { smoothstep } from "./geo"
import { noise1 } from "./noise"
import { hashInts, hashString, rngFor } from "./random"
import { READING_MS, type CityTruth, type CityWeather, type DayChoice, type DayKind, type DayWindow, type Reading } from "./weather"

export interface Bracket extends Quote { key: string; index: number }

export interface Ladder {
  /** "denver/today/high" */
  key: string
  cityId: string
  day: DayChoice
  date: string
  kind: DayKind
  /** cold to warm: the lower tail, six 2° brackets, the upper tail */
  brackets: Bracket[]
  /** the temperature the ladder implied over the last 30 hours, oldest first; the last is now */
  expected: Reading[]
}

export interface RainMarket { key: string; cityId: string; day: DayChoice; date: string; bid: number | null; ask: number | null; rained: boolean }

/** What prices a ladder at any moment: the day, its brackets' edges, the city's readings and the truth, with the running
 *  extremes worked out once so pricing a moment costs only the brackets. */
export interface LadderModel {
  seed: number
  key: string
  keyHash: number
  kind: DayKind
  window: DayWindow
  edges: ReadonlyArray<readonly [number | null, number | null]>
  path: readonly Reading[]
  truth: CityTruth
  /** for each reading, the day's extreme read up to and including it; null before the day began */
  running: ReadonlyArray<number | null>
  /** for each sample of the truth, its extreme from there to the end of the day; NaN outside the day */
  toCome: Float64Array
}

export const BRACKETS = 6
const HOUR = 3_600_000

/** The standard normal distribution function (Abramowitz and Stegun 7.1.26, error below 1e-7). */
export function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.3275911 * x)
  const erf = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x)
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2
}

/** The edges of a ladder centred on `centre`: brackets centre−6..−5 up to centre+4..+5, and the two tails. */
export function ladderEdges(centre: number): Array<[number | null, number | null]> {
  const first = centre - BRACKETS
  const out: Array<[number | null, number | null]> = [[null, first - 1]]
  for (let k = 0; k < BRACKETS; k++) out.push([first + 2 * k, first + 2 * k + 1])
  out.push([first + 2 * BRACKETS, null])
  return out
}

const more = (kind: DayKind, a: number, b: number): number => (kind === "high" ? Math.max(a, b) : Math.min(a, b))

/** The reading so far in the day (the highest for a high, the lowest for a low) as of τ; null before the day began.
 *  Read from the running extremes worked out once, as the readings come every 20 minutes. */
function runningAt(m: LadderModel, tau: number): number | null {
  const i = Math.min(m.running.length - 1, Math.floor((tau - m.path[0][0]) / READING_MS))
  return i < 0 ? null : m.running[i]
}

/** The truth's extreme over what is left of the day after τ (the extremes from each sample on, worked out once). */
function stillToCome(m: LadderModel, tau: number): number {
  const k = Math.max(0, Math.ceil((Math.max(tau, m.window.startMs) - m.truth.t0) / READING_MS))
  const v = k < m.toCome.length ? m.toCome[k] : Number.NaN
  return Number.isNaN(v) ? (runningAt(m, tau) ?? 0) : v
}

/** Each bracket's chance of settling Yes, as the market sees it at τ; they sum to one. */
export function ladderOdds(m: LadderModel, tau: number): number[] {
  const left = (m.window.endMs - Math.max(tau, m.window.startMs)) / HOUR, lead = Math.max(0, m.window.startMs - tau) / HOUR
  const sigma = 0.7 + 0.09 * left + 0.05 * lead
  const wander = 0.8 * sigma * noise1(tau / HOUR / 6, hashInts(m.seed, m.keyHash))
  // a day's extreme of noisy readings runs a little past the truth's
  const mu = stillToCome(m, tau) + (m.kind === "high" ? 0.35 : -0.35) + wander
  const run = runningAt(m, tau)
  // P(final < x): a high ends at or above what has been read, a low at or below it
  const below = (x: number | null, end: 0 | 1): number => {
    if (x == null) return end
    if (run != null && m.kind === "high" && x <= run) return 0
    if (run != null && m.kind === "low" && x > run) return 1
    return normalCdf((x - mu) / sigma)
  }
  return m.edges.map(([lo, hi]) => Math.max(0, below(hi == null ? null : hi + 0.5, 1) - below(lo == null ? null : lo - 0.5, 0)))
}

/** Chances rounded to half cents that sum to exactly 100¢ (largest remainder). */
export function halfCents(odds: readonly number[]): number[] {
  const total = odds.reduce((s, p) => s + p, 0) || 1
  const units = odds.map((p) => (200 * p) / total)
  const floors = units.map(Math.floor)
  let spare = 200 - floors.reduce((s, u) => s + u, 0)
  const byRemainder = units.map((u, i) => [u - Math.floor(u), i] as const).sort((a, b) => b[0] - a[0])
  for (const [, i] of byRemainder) {
    if (spare <= 0) break
    floors[i]++
    spare--
  }
  return floors.map((u) => u / 2)
}

/** A bid and an offer whose price (bracketPrice) is `t` cents: a spread of 1 to 4¢ around it, a bare offer of 1–2¢
 *  below 1¢ (or nothing at all), a bare bid at 99¢. `u` is a uniform draw for the spread, `wide` widens it. */
export function quoteFor(t: number, u: number, wide: boolean): { bid: number | null; ask: number | null } {
  if (t <= 0) return u < 0.4 ? { bid: null, ask: null } : { bid: null, ask: 1 }
  if (t <= 1) return { bid: null, ask: Math.round(2 * t) }
  if (t >= 99) return { bid: 99, ask: null }
  const narrow = u < (wide ? 0.35 : 0.7)
  let h = Number.isInteger(t) ? (narrow ? 1 : 2) : narrow ? 0.5 : 1.5
  if (t - h < 1 || t + h > 99) h = Number.isInteger(t) ? 1 : 0.5
  return { bid: t - h, ask: t + h }
}

/** The ladder's quotes at τ. */
export function quotesAt(m: LadderModel, tau: number, day: DayChoice): Quote[] {
  const cents = halfCents(ladderOdds(m, tau))
  const slot = Math.floor(tau / READING_MS)
  return m.edges.map(([lo, hi], k) => ({ lo, hi, ...quoteFor(cents[k], hashInts(m.seed, m.keyHash, k, slot) / 4294967296, day === "tomorrow") }))
}

export function ladderModel(seed: number, weather: CityWeather, truth: CityTruth, day: DayChoice, kind: DayKind): LadderModel {
  const key = `${weather.cityId}/${day}/${kind}`
  const window = weather[day]
  const listed = weather.forecast[day][kind] + 0.7 * rngFor(seed, `list/${key}`).normal()
  const running: Array<number | null> = []
  let best: number | null = null
  for (const [ms, f] of weather.path) {
    if (ms >= window.startMs) best = best == null ? f : more(kind, best, f)
    running.push(best)
  }
  const toCome = new Float64Array(truth.temps.length).fill(Number.NaN)
  for (let k = truth.temps.length - 1; k >= 0; k--) {
    const t = truth.t0 + k * READING_MS
    if (t < window.startMs || t >= window.endMs) continue
    const next = k + 1 < toCome.length ? toCome[k + 1] : Number.NaN
    toCome[k] = Number.isNaN(next) ? truth.temps[k] : more(kind, truth.temps[k], next)
  }
  return { seed, key, keyHash: hashString(key), kind, window, edges: ladderEdges(Math.round(listed)), path: weather.path, truth, running, toCome }
}

export function buildLadder(m: LadderModel, day: DayChoice, atMs: number): Ladder {
  const quotes = quotesAt(m, atMs, day)
  const expected: Reading[] = []
  for (const [ms] of m.path) {
    if (ms >= atMs) break
    const f = impliedTemperature(quotesAt(m, ms, day))
    if (f != null) expected.push([ms, Math.round(f * 10) / 10])
  }
  const now = impliedTemperature(quotes)
  if (now != null) expected.push([atMs, Math.round(now * 10) / 10])
  const [cityId, , kind] = m.key.split("/")
  return {
    key: m.key, cityId, day, date: m.window.date, kind: kind as DayKind, expected,
    brackets: quotes.map((q, index) => ({ ...q, key: `${m.key}/${index}`, index })),
  }
}

/** The Yes price of a ladder's bracket at τ, ¢ (the market's chance, unrounded). */
export const bracketYesAt = (m: LadderModel, index: number, tau: number): number => 100 * ladderOdds(m, tau)[index]

/** The chance it rains at the city during a day, as the market sees it at τ: all but certain once it has, else from
 *  the heaviest rain still to come that day. */
export function rainChance(truth: CityTruth, window: DayWindow, tau: number, wetAt: number): number {
  let rained = false, ahead = 0
  for (let k = 0; k < truth.rain.length; k++) {
    const t = truth.t0 + k * READING_MS
    if (t < window.startMs || t >= window.endMs) continue
    if (t <= tau && truth.rain[k] >= wetAt) rained = true
    if (t > tau) ahead = Math.max(ahead, truth.rain[k])
  }
  if (rained) return 0.995
  const base = tau < window.startMs ? 0.08 : 0.02
  return base + (0.94 - base) * smoothstep(0.12, 0.55, ahead)
}

export function buildRain(seed: number, weather: CityWeather, truth: CityTruth, day: DayChoice, atMs: number, wetAt: number): RainMarket {
  const window = weather[day]
  const p = rainChance(truth, window, atMs, wetAt)
  const key = `${weather.cityId}/${day}/rain`
  const rained = p > 0.99
  const t = rained ? 99 : Math.min(97, Math.max(1, Math.round(100 * p)))
  const q = quoteFor(t, hashInts(seed, hashString(key)) / 4294967296, day === "tomorrow")
  return { key, cityId: weather.cityId, day, date: window.date, bid: q.bid, ask: q.ask, rained }
}
