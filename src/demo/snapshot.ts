// The whole generated world for one seed: the moment shown, about 300 stations' readings (now, and tomorrow's forecast
// high), each city's weather, its markets (high and low ladders and rain, today and tomorrow), your positions and resting
// orders on them, and your bets settled over the last week. The same seed always gives the same snapshot. PURE.
import { bracketPrice } from "../market/brackets"
import { CITIES } from "./cities"
import { sceneFor, siteOf, temperatureAt, WET, type Scene } from "./climate"
import { bracketYesAt, buildLadder, buildRain, ladderModel, rainChance, type Ladder, type RainMarket } from "./markets"
import { stationSites } from "./stations"
import { cityWeather, READING_MS, sensorNoise, stationTomorrowHigh, type CityWeather, type DayChoice, type DayKind } from "./weather"
import { yourOrders, yourPositions, yourSettled, type Position, type RestingOrder, type SettledBet, type Tradable } from "./yours"

export interface Station {
  lon: number
  lat: number
  /** the city it stands in, if any */
  cityId: string | null
  /** its reading at the newest reading time, °F to a tenth */
  now: number
  /** the forecast high for tomorrow there, °F */
  tomorrowHigh: number
}

export interface Snapshot {
  seed: number
  /** the moment shown, and the time of the newest readings (on the 20-minute reading clock) */
  atMs: number
  readingMs: number
  scene: Scene
  stations: Station[]
  /** in the order of CITIES */
  weather: CityWeather[]
  ladders: Ladder[]
  rain: RainMarket[]
  positions: Position[]
  orders: RestingOrder[]
  settled: SettledBet[]
}

export const DEFAULT_SEED = 10
const DAYS: readonly DayChoice[] = ["today", "tomorrow"]
const KINDS: readonly DayKind[] = ["high", "low"]

export function generate(seed: number): Snapshot {
  const scene = sceneFor(seed)
  const readingMs = Math.floor(scene.atMs / READING_MS) * READING_MS
  const weather: CityWeather[] = [], ladders: Ladder[] = [], rain: RainMarket[] = [], markets: Tradable[] = []

  CITIES.forEach((city, i) => {
    const { weather: w, truth } = cityWeather(scene, city, i)
    weather.push(w)
    for (const day of DAYS) {
      for (const kind of KINDS) {
        const model = ladderModel(seed, w, truth, day, kind)
        const ladder = buildLadder(model, day, scene.atMs)
        ladders.push(ladder)
        for (const b of ladder.brackets) {
          markets.push({ key: b.key, cityId: city.id, day, kind, index: b.index, bid: b.bid, ask: b.ask, yesAt: (ms) => bracketYesAt(model, b.index, ms) })
        }
      }
      const market = buildRain(seed, w, truth, day, scene.atMs, WET)
      rain.push(market)
      markets.push({ key: market.key, cityId: city.id, day, kind: "rain", index: 0, bid: market.bid, ask: market.ask, yesAt: (ms) => 100 * rainChance(truth, w[day], ms, WET) })
    }
  })

  const slot = readingMs / READING_MS
  const stations: Station[] = stationSites(seed).map((s, i) => {
    const site = siteOf(s.lon, s.lat)
    const city = s.cityId ? weather.find((w) => w.cityId === s.cityId) : undefined
    const now = city ? city.now[1] : Math.round((temperatureAt(scene, site, readingMs) + sensorNoise(seed, i, slot)) * 10) / 10
    return { lon: s.lon, lat: s.lat, cityId: s.cityId, now, tomorrowHigh: stationTomorrowHigh(scene, site) }
  })

  const todayOf = (id: string): string => weather.find((w) => w.cityId === id)?.today.date ?? ""
  return {
    seed, atMs: scene.atMs, readingMs, scene, stations, weather, ladders, rain,
    positions: yourPositions(seed, scene.atMs, CITIES, markets),
    orders: yourOrders(seed, scene.atMs, CITIES, markets),
    settled: yourSettled(scene, CITIES, (c) => todayOf(c.id)),
  }
}

/** A market's Yes price now, ¢: a bracket's or a rain market's. */
export function priceOf(snapshot: Snapshot, key: string): number | null {
  const [cityId, day, kind, index] = key.split("/")
  if (kind === "rain") {
    const m = snapshot.rain.find((x) => x.cityId === cityId && x.day === day)
    return m ? bracketPrice(m.bid, m.ask) : null
  }
  const b = snapshot.ladders.find((l) => l.key === `${cityId}/${day}/${kind}`)?.brackets[Number(index)]
  return b ? bracketPrice(b.bid, b.ask) : null
}
