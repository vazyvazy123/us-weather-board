// Rough geography for the generated climate: the Pacific coast and the Atlantic and Gulf coast as coarse polylines (for
// how close the sea is), and a smooth sketch of the ground's height (the High Plains rising to the Rockies, the
// intermountain plateau, the Cascade and Sierra wall, the low deserts, the Appalachians). Hand-drawn at a coarse scale;
// enough to give the made-up weather the right shape, not a survey. PURE.

type LonLat = readonly [number, number]

export const PACIFIC_COAST: readonly LonLat[] = [
  [-124.7, 48.4], [-124.1, 46.9], [-123.9, 45.5], [-124.1, 44.0], [-124.5, 42.8], [-124.2, 41.0], [-123.8, 39.6],
  [-123.0, 38.0], [-122.5, 37.5], [-121.9, 36.6], [-121.0, 35.5], [-120.6, 34.6], [-119.5, 34.4], [-118.5, 34.0],
  [-118.0, 33.7], [-117.3, 33.0], [-117.1, 32.5],
]

/** Puget Sound reaches far inland; Seattle's weather is a coast's. */
export const PUGET_SOUND: readonly LonLat[] = [[-122.8, 48.1], [-122.4, 47.6], [-122.6, 47.2], [-122.9, 47.1]]

export const ATLANTIC_GULF_COAST: readonly LonLat[] = [
  [-67.0, 44.8], [-68.5, 44.3], [-70.2, 43.6], [-70.8, 42.6], [-70.0, 41.7], [-71.4, 41.4], [-72.9, 41.2], [-74.0, 40.6],
  [-74.1, 39.7], [-74.9, 38.9], [-75.5, 38.3], [-76.0, 37.0], [-75.6, 35.5], [-76.6, 34.6], [-78.0, 33.8], [-79.2, 33.2],
  [-80.5, 32.2], [-81.3, 31.2], [-81.4, 30.0], [-80.6, 28.4], [-80.1, 26.8], [-80.2, 25.7], [-80.9, 25.1], [-81.8, 26.1],
  [-82.6, 27.5], [-82.8, 29.0], [-83.8, 29.9], [-85.3, 29.7], [-86.6, 30.4], [-88.1, 30.4], [-89.4, 30.2], [-89.6, 29.3],
  [-90.5, 29.1], [-91.8, 29.5], [-93.8, 29.7], [-94.8, 29.3], [-96.4, 28.3], [-97.3, 27.5], [-97.2, 26.0],
]

const APPALACHIANS: readonly LonLat[] = [[-85.6, 34.3], [-81.5, 37.0], [-77.5, 39.6], [-75.3, 42.3]]

const KM_PER_DEG = 111.2

/** Distance in km from a place to a polyline, on a flat map local to the place (good to a few percent here). */
export function kmToLine(lon: number, lat: number, line: readonly LonLat[]): number {
  const kx = KM_PER_DEG * Math.cos((lat * Math.PI) / 180), ky = KM_PER_DEG
  let best = Infinity
  for (let i = 1; i < line.length; i++) {
    const ax = (line[i - 1][0] - lon) * kx, ay = (line[i - 1][1] - lat) * ky
    const bx = (line[i][0] - lon) * kx, by = (line[i][1] - lat) * ky
    const dx = bx - ax, dy = by - ay
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy))
  }
  return best
}

export const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const bump = (dx: number, dy: number): number => Math.exp(-(dx * dx + dy * dy))

/** A sketch of the ground's height in feet, from the km to the Pacific (`pacificKm`). */
export function groundFeet(lon: number, lat: number, pacificKm: number): number {
  // the High Plains rise westward from about 97° W to the foot of the Rockies near 104.5° W, and the plateau beyond
  // holds that height until the land falls to the Pacific valleys
  const plains = smoothstep(-97, -104.5, lon) * 4500 * smoothstep(120, 320, pacificKm)
  const rockies = 2500 * bump((lon + 106.5) / 1.6, 0) * smoothstep(31.5, 34, lat) * (1 - smoothstep(46.5, 49.5, lat))
  const wall = 3200 * bump((pacificKm - 215) / 55, 0) * smoothstep(35, 37, lat)
  const sonoran = 4800 * bump((lon + 113.5) / 2.4, (lat - 33.2) / 1.8)
  const mojave = 2600 * bump((lon + 115.8) / 1.6, (lat - 35.8) / 1.4)
  const appalachians = 1600 * Math.exp(-((kmToLine(lon, lat, APPALACHIANS) / 120) ** 2))
  return Math.max(0, plains + rockies + wall - sonoran - mojave + appalachians)
}
