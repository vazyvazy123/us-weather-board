// The generated weather: a temperature and a rain intensity at any place and moment over the lower 48, from one seed.
//
//   temperature = the place's climate for the day of the year (a latitude gradient; the sea's pull on the coasts, which
//                 run milder and swing less; the high ground; the warm low deserts)
//               + a daily cycle that follows the sun, so it peaks mid-afternoon in each city's own local time and has
//                 no seams at time zone borders, damped under rain
//               + a cold front sweeping east-south-east (a tanh step across a bowed line)
//               + smooth noise drifting east (the weather that is not the front)
//
// Rain falls in a patchy band just ahead of the front, in showers near the Gulf and in drizzle on the north Pacific coast.
// Every part is a smooth function of place and time, so stations, cities and hours all agree with each other. PURE.
import { fbm2, noise2 } from "./noise"
import { rngFor } from "./random"
import { ATLANTIC_GULF_COAST, groundFeet, kmToLine, PACIFIC_COAST, PUGET_SOUND, smoothstep } from "./geo"

/** A place's climate: everything about it that does not change with the weather. */
export interface Site {
  lon: number
  lat: number
  /** the yearly mean, °F */
  mean: number
  /** half the swing between the coldest and the warmest time of year, °F */
  yearHalf: number
  /** half the usual swing between night and afternoon in summer, °F (less in winter) */
  dayHalf: number
  /** how much the summer sea fog cools it, 0..1 (central California's coast) */
  marine: number
  /** km to the Pacific and to the Atlantic or Gulf */
  pacificKm: number
  atlanticKm: number
}

export interface Front {
  /** where it crosses at the moment shown */
  lon0: number
  lat0: number
  /** unit vector it moves along (east, north), toward the warm side */
  nx: number
  ny: number
  speedKmh: number
  /** cold side minus warm side, °F (positive) */
  deltaF: number
  widthKm: number
  /** how far its middle runs ahead of its ends, km at 1500 km along it */
  bowKm: number
}

export interface Scene {
  seed: number
  /** the moment shown */
  atMs: number
  yearStartMs: number
  /** how much warmer or colder than usual the whole country is, °F */
  anomaly: number
  front: Front
}

export const REFERENCE_YEAR = 2025
const HOUR = 3_600_000
const KM_PER_DEG = 111.2

export function siteOf(lon: number, lat: number): Site {
  const pacificKm = Math.min(kmToLine(lon, lat, PACIFIC_COAST), kmToLine(lon, lat, PUGET_SOUND))
  const atlanticKm = kmToLine(lon, lat, ATLANTIC_GULF_COAST)
  const pacific = Math.exp(-pacificKm / 110)
  // the westerlies carry the Pacific's mildness ashore but take the Atlantic's out to sea, so the east coast feels the
  // sea far less, except in Florida, between two warm seas
  const eastSea = 0.32 + 0.35 * smoothstep(31, 26, lat)
  const sea = Math.min(1, pacific + eastSea * Math.exp(-atlanticKm / 140))
  const feet = groundFeet(lon, lat, pacificKm)
  const desert = 12 * Math.exp(-(((lon + 114) / 3.4) ** 2 + ((lat - 35) / 3.0) ** 2))
  const mean = 67 - 1.72 * (lat - 32.8) + pacific * Math.max(0, lat - 37.5) * 1.15 - 0.7 * (feet / 1000) + desert
  const yearHalf = (14.6 + 0.72 * (lat - 25)) * (1 - 0.7 * sea)
  const dry = 0.6 + 0.4 * smoothstep(-97, -108, lon)
  const humid = Math.exp(-atlanticKm / 350) * smoothstep(37, 31, lat)
  const dayHalf = 5 + 9 * (1 - sea) * dry * (1 - 0.35 * humid) + 0.35 * (feet / 1000)
  const marine = pacific * Math.exp(-(((lat - 37.5) / 2.5) ** 2))
  return { lon, lat, mean, yearHalf, dayHalf, marine, pacificKm, atlanticKm }
}

/** The moment shown and the weather pattern, from the seed: any day of the year, between 16:00 and 21:59 UTC (from late
 *  morning in the west to the evening in the east, every city on the same local date, each day well under way). */
export function sceneFor(seed: number): Scene {
  const r = rngFor(seed, "scene")
  const yearStartMs = Date.UTC(REFERENCE_YEAR, 0, 1)
  const atMs = yearStartMs + r.int(0, 364) * 24 * HOUR + r.int(16, 21) * HOUR + r.int(0, 59) * 60_000
  const angle = (r.range(-40, 5) * Math.PI) / 180
  const cold = 1.15 - 0.35 * seasonOf(atMs, yearStartMs)
  return {
    seed, atMs, yearStartMs,
    anomaly: r.range(-3, 3),
    front: {
      lon0: r.range(-101, -86), lat0: r.range(34, 41), nx: Math.cos(angle), ny: Math.sin(angle),
      speedKmh: r.range(22, 40), deltaF: r.range(10, 20) * cold, widthKm: r.range(70, 150), bowKm: r.range(100, 380),
    },
  }
}

/** −1 in mid-January through +1 in mid-July: the year's cycle at `ms`. */
export function seasonOf(ms: number, yearStartMs: number): number {
  const day = (ms - yearStartMs) / (24 * HOUR)
  return Math.cos((2 * Math.PI * (day - 200)) / 365.25)
}

/** The daily cycle's shape at a local solar hour, −0.5 at the coolest (near sunrise) to +0.5 at the warmest (mid-afternoon):
 *  a half cosine while it warms, then a fall that is quick after sunset and slow through the night. */
export function dayShape(hour: number, season: number): number {
  const hMin = 6.3 - 0.8 * season, hMax = 15
  if (hour >= hMin && hour < hMax) return -0.5 * Math.cos((Math.PI * (hour - hMin)) / (hMax - hMin))
  const since = (hour - hMax + 24) % 24, length = 24 - (hMax - hMin), k = 0.25
  return 0.5 - (1 - Math.exp(-k * since)) / (1 - Math.exp(-k * length))
}

/** The front's frame at a place and moment: km ahead of the front (negative behind it) and km along it. */
export function frontFrame(front: Front, atMs: number, lon: number, lat: number, ms: number): { ahead: number; along: number } {
  const px = (lon - front.lon0) * KM_PER_DEG * Math.cos((front.lat0 * Math.PI) / 180), py = (lat - front.lat0) * KM_PER_DEG
  const along = -front.ny * px + front.nx * py
  const travelled = (front.speedKmh * (ms - atMs)) / HOUR
  return { ahead: front.nx * px + front.ny * py - travelled + front.bowKm * (along / 1500) ** 2, along }
}

/** How strong the front is along its length: full in the middle, fading out at its trailing south-west end. */
const frontReach = (along: number): number => smoothstep(-2300, -1100, along) * (1 - 0.4 * smoothstep(1400, 2600, along))

/** Rain intensity, 0 (dry) to 1 (heavy). */
export function rainAt(scene: Scene, site: Site, ms: number): number {
  const { ahead, along } = frontFrame(scene.front, scene.atMs, site.lon, site.lat, ms)
  const hours = (ms - scene.atMs) / HOUR
  const patch = 0.5 + 0.5 * noise2(along / 260, ahead / 400 + 3.1, scene.seed + 17)
  const band = Math.exp(-(((ahead - 70) / 120) ** 2)) * (0.35 + 0.75 * patch) * frontReach(along)
  const gulf = Math.exp(-site.atlanticKm / 500) * smoothstep(37, 30, site.lat)
  const showers = Math.max(0, fbm2(site.lon * 0.33 - hours * 0.03, site.lat * 0.33, scene.seed + 29, 2) - 0.35) * 2.4 * gulf
  const winter = (1 - seasonOf(ms, scene.yearStartMs)) / 2
  const drizzle = Math.exp(-site.pacificKm / 220) * smoothstep(41, 46, site.lat) * winter
    * Math.max(0, 0.6 + noise2(site.lon * 0.5 - hours * 0.04, site.lat * 0.5, scene.seed + 41))
  return Math.min(1, band + showers + drizzle)
}

/** At or above this rain intensity it is raining at a place. */
export const WET = 0.42

/** The temperature at a place and moment, °F (to full precision; stations read it to a tenth). `rain` may be passed in
 *  when already worked out for the same place and moment. */
export function temperatureAt(scene: Scene, site: Site, ms: number, rain = rainAt(scene, site, ms)): number {
  const season = seasonOf(ms, scene.yearStartMs)
  const solarHour = (((ms / HOUR + site.lon / 15) % 24) + 24) % 24
  const cloud = Math.min(1, 1.4 * rain)
  // short winter days swing less than summer ones
  const daily = 2 * site.dayHalf * (0.8 + 0.2 * season) * (1 - 0.5 * cloud) * dayShape(solarHour, season)
  const fog = -7 * site.marine * Math.max(0, season)
  // the air ahead of the front is a little warmer than usual, the air behind it much colder
  const { ahead, along } = frontFrame(scene.front, scene.atMs, site.lon, site.lat, ms)
  const front = scene.front.deltaF * ((1 + Math.tanh(ahead / scene.front.widthKm)) / 2 - 0.85) * frontReach(along)
  const hours = (ms - scene.atMs) / HOUR
  const drift = 4.5 * fbm2(site.lon * 0.09 + hours * 0.01, site.lat * 0.11 - hours * 0.002, scene.seed + 5)
  return site.mean + site.yearHalf * season + scene.anomaly + daily + fog + front + drift
}
