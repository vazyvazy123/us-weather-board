// The generated weather stations: one at each city's centre and the rest spread over the lower 48 by best-candidate
// sampling (Mitchell's algorithm: of a few random spots on land, keep the one farthest from every station so far). Done
// in the outline's equal-area units, so stations are spread evenly by area, then taken back to longitude and latitude.
// PURE.
import { buildLandMask, isLand, type LandMask } from "../map/landMask"
import { OUTLINE_H, OUTLINE_W, projectUs, unprojectUs } from "../map/usMap"
import { CITIES } from "./cities"
import { rngFor } from "./random"

export const STATION_COUNT = 300
/** random spots tried for each new station; more gives a more even spread */
const CANDIDATES = 12

export interface StationSite {
  lon: number
  lat: number
  /** the city whose centre it stands at, if any */
  cityId: string | null
}

let mask: LandMask | null = null
const landMask = (): LandMask => (mask ??= buildLandMask(2))

export function stationSites(seed: number, count = STATION_COUNT): StationSite[] {
  const r = rngFor(seed, "stations")
  const land = landMask()
  const placed: Array<[number, number]> = CITIES.map((c) => projectUs(c.lon, c.lat))
  const sites: StationSite[] = CITIES.map((c) => ({ lon: c.lon, lat: c.lat, cityId: c.id }))
  const spot = (): [number, number] => {
    for (;;) {
      const x = r.range(0, OUTLINE_W), y = r.range(0, OUTLINE_H)
      if (isLand(land, x, y)) return [x, y]
    }
  }
  while (sites.length < count) {
    let best: [number, number] = spot(), bestD = -1
    for (let c = 0; c < CANDIDATES; c++) {
      const cand = c === 0 ? best : spot()
      let near = Infinity
      for (const [px, py] of placed) near = Math.min(near, (px - cand[0]) ** 2 + (py - cand[1]) ** 2)
      if (near > bestD) { bestD = near; best = cand }
    }
    placed.push(best)
    const [lon, lat] = unprojectUs(best[0], best[1])
    sites.push({ lon, lat, cityId: null })
  }
  return sites
}

/** The land mask the stations were sampled in, for checks. */
export const stationLand = landMask
