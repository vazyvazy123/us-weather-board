// The lower 48 as the map draws it: places projected into the outline's units (usOutline.ts, an Albers equal-area conic
// 1000 units across, y down) and back, the outline fitted into a box, its rings as point lists, and its land, coast and
// state borders as canvas paths. Everything but usPaths is PURE.
import { ARCS, BORDERS, COAST, OUTLINE_H, OUTLINE_W, PROJECTION, RINGS } from "./usOutline"

export { OUTLINE_H, OUTLINE_W }

const RAD = Math.PI / 180
const N = (Math.sin(29.5 * RAD) + Math.sin(45.5 * RAD)) / 2
const C = Math.cos(29.5 * RAD) ** 2 + 2 * N * Math.sin(29.5 * RAD)
const RHO0 = Math.sqrt(C - 2 * N * Math.sin(37.5 * RAD)) / N

/** A place in the outline's units (x east, y down). */
export function projectUs(lon: number, lat: number): [number, number] {
  const rho = Math.sqrt(C - 2 * N * Math.sin(lat * RAD)) / N
  const theta = N * (lon + 96) * RAD
  return [(rho * Math.sin(theta) - PROJECTION.minX) * PROJECTION.k, (PROJECTION.maxY - (RHO0 - rho * Math.cos(theta))) * PROJECTION.k]
}

/** The longitude and latitude at a point of the outline's units: projectUs undone. */
export function unprojectUs(x: number, y: number): [number, number] {
  const px = x / PROJECTION.k + PROJECTION.minX
  const py = RHO0 - (PROJECTION.maxY - y / PROJECTION.k)
  const rho = Math.hypot(px, py)
  const theta = Math.atan2(px, py)
  const sinLat = (C - rho * rho * N * N) / (2 * N)
  return [theta / (N * RAD) - 96, Math.asin(Math.max(-1, Math.min(1, sinLat))) / RAD]
}

/** Where the outline sits in a drawing: a point (x, y) of the outline is drawn at (ox + x·k, oy + y·k). */
export interface UsFit { k: number; ox: number; oy: number }

export interface Box { x: number; y: number; w: number; h: number }

/** The outline as large as fits in `box` less `pad` on every side, centred in it. */
export function fitUs(box: Box, pad: number): UsFit {
  const k = Math.max(0.01, Math.min((box.w - 2 * pad) / OUTLINE_W, (box.h - 2 * pad) / OUTLINE_H))
  return { k, ox: box.x + (box.w - OUTLINE_W * k) / 2, oy: box.y + (box.h - OUTLINE_H * k) / 2 }
}

/** A place in a fitted drawing, in drawing pixels. */
export function placeUs(fit: UsFit, lon: number, lat: number): [number, number] {
  const [x, y] = projectUs(lon, lat)
  return [fit.ox + x * fit.k, fit.oy + y * fit.k]
}

/** Calls `point` for every point of an arc in walking order (a negative index ~i walks arc i backwards), skipping the
 *  first point unless `first`, so arcs chained in a ring do not repeat the point they share. */
function walk(arc: number, first: boolean, point: (x: number, y: number) => void): void {
  const pts = ARCS[arc < 0 ? ~arc : arc]
  const n = pts.length / 2
  for (let j = first ? 0 : 1; j < n; j++) {
    const i = arc < 0 ? n - 1 - j : j
    point(pts[i * 2], pts[i * 2 + 1])
  }
}

let rings: Array<readonly number[]> | null = null

/** Every state's rings as flat [x0, y0, x1, y1, ...] lists in the outline's units, each closed back to its start. */
export function ringPoints(): ReadonlyArray<readonly number[]> {
  if (rings) return rings
  rings = RINGS.map((ring) => {
    const out: number[] = []
    ring.forEach((arc, n) => walk(arc, n === 0, (x, y) => out.push(x, y)))
    return out
  })
  return rings
}

/** The arcs as listed (indices into ARCS), for the shared-edge checks. */
export const outlineParts = { arcs: ARCS, rings: RINGS, coast: COAST, borders: BORDERS } as const

let paths: { land: Path2D; coast: Path2D; borders: Path2D } | null = null

/** The land (every state's rings, filled nonzero), the coast and the state borders as paths in the outline's units. */
export function usPaths(): { land: Path2D; coast: Path2D; borders: Path2D } {
  if (paths) return paths
  const land = new Path2D(), coast = new Path2D(), borders = new Path2D()
  for (const ring of ringPoints()) {
    land.moveTo(ring[0], ring[1])
    for (let i = 2; i < ring.length; i += 2) land.lineTo(ring[i], ring[i + 1])
    land.closePath()
  }
  const line = (path: Path2D, arc: number): void => {
    let started = false
    walk(arc, true, (x, y) => {
      if (started) path.lineTo(x, y)
      else path.moveTo(x, y)
      started = true
    })
  }
  for (const arc of COAST) line(coast, arc)
  for (const arc of BORDERS) line(borders, arc)
  paths = { land, coast, borders }
  return paths
}
