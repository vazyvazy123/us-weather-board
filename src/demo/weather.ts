// Each city's weather as its station saw it: the generated field sampled at the city every 20 minutes, read to a tenth of
// a degree with a little sensor noise; the running high and low since local midnight; whether it is raining now and
// whether it has rained today; and the forecast high and low for today and tomorrow (the day's true extremes plus a
// smooth forecast error that neighbouring places share). PURE.
import type { City } from "./cities"
import { rainAt, siteOf, temperatureAt, WET, type Scene, type Site } from "./climate"
import { localDate, midnightOf } from "./localTime"
import { fbm2 } from "./noise"
import { hashInts } from "./random"

export const READING_MS = 20 * 60_000
export const PATH_HOURS = 30
/** the most a reading's sensor noise moves it, °F */
export const SENSOR_NOISE_F = 0.6

/** A reading: [epoch ms, °F]. */
export type Reading = readonly [number, number]
export type DayKind = "high" | "low"
export type DayChoice = "today" | "tomorrow"

export interface DayWindow { date: string; startMs: number; endMs: number }
export interface DayForecast { high: number; low: number }

export interface CityWeather {
  cityId: string
  today: DayWindow
  tomorrow: DayWindow
  /** the station's readings every 20 minutes over the last 30 hours, oldest first; the last is the reading now */
  path: Reading[]
  now: Reading
  /** the highest and lowest reading since local midnight, and when each was read */
  high: Reading
  low: Reading
  wet: boolean
  rainedToday: boolean
  forecast: Record<DayChoice, DayForecast>
}

/** What the markets need beyond what is shown: the field at the city without sensor noise, and the rain there, every
 *  20 minutes from the first reading to the end of tomorrow. */
export interface CityTruth { t0: number; temps: Float64Array; rain: Float64Array; site: Site }

const round1 = (f: number): number => Math.round(f * 10) / 10
const slotOf = (ms: number): number => Math.floor(ms / READING_MS)

/** A reading's sensor noise, the same for a station and slot whenever it is asked for. */
export function sensorNoise(seed: number, station: number, slot: number): number {
  return (hashInts(seed, station, slot) / 4294967296 - 0.5) * 2 * SENSOR_NOISE_F
}

/** The forecast's error at a place, °F: smooth across the map (neighbours share it), larger a day further out. */
export function forecastError(seed: number, kind: DayKind, day: DayChoice, lon: number, lat: number): number {
  const sigma = day === "today" ? 1.6 : 2.6
  return sigma * fbm2(lon * 0.12 + (kind === "high" ? 0 : 40), lat * 0.12 + (day === "today" ? 0 : 40), seed + 101, 2)
}

export function dayWindows(atMs: number, tz: string): Record<DayChoice, DayWindow> {
  const date = localDate(atMs, tz)
  const start = midnightOf(date, tz), next = midnightOf(date, tz, 1), after = midnightOf(date, tz, 2)
  return { today: { date, startMs: start, endMs: next }, tomorrow: { date: localDate(next, tz), startMs: next, endMs: after } }
}

/** The extreme of a series over [startMs, endMs). */
export function extremeOf(truth: CityTruth, startMs: number, endMs: number, kind: DayKind): number {
  let best = kind === "high" ? -Infinity : Infinity
  for (let k = 0; k < truth.temps.length; k++) {
    const t = truth.t0 + k * READING_MS
    if (t < startMs || t >= endMs) continue
    best = kind === "high" ? Math.max(best, truth.temps[k]) : Math.min(best, truth.temps[k])
  }
  return best
}

export function cityTruth(scene: Scene, city: City, endMs: number): CityTruth {
  const site = siteOf(city.lon, city.lat)
  const first = slotOf(scene.atMs) - PATH_HOURS * 3
  const n = slotOf(endMs) - first + 1
  const temps = new Float64Array(n), rain = new Float64Array(n)
  for (let k = 0; k < n; k++) {
    const ms = (first + k) * READING_MS
    rain[k] = rainAt(scene, site, ms)
    temps[k] = temperatureAt(scene, site, ms, rain[k])
  }
  return { t0: first * READING_MS, temps, rain, site }
}

/** A city's weather at the moment shown, and the truth behind it. `station` numbers its sensor noise. */
export function cityWeather(scene: Scene, city: City, station: number): { weather: CityWeather; truth: CityTruth } {
  const days = dayWindows(scene.atMs, city.tz)
  const truth = cityTruth(scene, city, days.tomorrow.endMs)
  const firstSlot = truth.t0 / READING_MS, lastSlot = slotOf(scene.atMs)
  const path: Reading[] = []
  let rained = false
  for (let s = firstSlot; s <= lastSlot; s++) {
    const k = s - firstSlot, ms = s * READING_MS
    path.push([ms, round1(truth.temps[k] + sensorNoise(scene.seed, station, s))])
    if (ms >= days.today.startMs && truth.rain[k] >= WET) rained = true
  }
  const sinceMidnight = path.filter(([ms]) => ms >= days.today.startMs)
  const high = sinceMidnight.reduce((a, b) => (b[1] > a[1] ? b : a))
  const low = sinceMidnight.reduce((a, b) => (b[1] < a[1] ? b : a))
  const forecastOf = (day: DayChoice): DayForecast => {
    const w = days[day]
    const f = (kind: DayKind): number => Math.round(extremeOf(truth, w.startMs, w.endMs, kind) + forecastError(scene.seed, kind, day, city.lon, city.lat))
    const high = f("high"), low = f("low")
    // two errors pulling opposite ways can cross a mild day's numbers; a forecast's high is never below its low
    return { high: Math.max(high, low + 1), low }
  }
  const nowIdx = lastSlot - firstSlot
  return {
    truth,
    weather: {
      cityId: city.id, today: days.today, tomorrow: days.tomorrow, path, now: path[path.length - 1], high, low,
      wet: truth.rain[nowIdx] >= WET, rainedToday: rained, forecast: { today: forecastOf("today"), tomorrow: forecastOf("tomorrow") },
    },
  }
}

/** A station's forecast high for the day after the moment shown: the warmest hour of its daytime (8 am to 8 pm by the
 *  sun), with the same smooth error the cities' forecasts carry. */
export function stationTomorrowHigh(scene: Scene, site: Site): number {
  const utcMidnight = Math.floor(scene.atMs / 86_400_000) * 86_400_000 + 86_400_000
  const solarMidnight = utcMidnight - (site.lon / 15) * 3_600_000
  let best = -Infinity
  for (let h = 8; h <= 20; h++) best = Math.max(best, temperatureAt(scene, site, solarMidnight + h * 3_600_000))
  return round1(best + forecastError(scene.seed, "high", "tomorrow", site.lon, site.lat))
}
