// The temperature across the map from station readings. A grid of cells covers the drawing; each cell's value is a
// blend of the stations within reach, weighted by a modified Shepard kernel w = (1 − d²/R²)² / (d² + s²): close stations
// count most, the softening s keeps a cell sitting on a station from spiking, and the weight falls smoothly to zero at
// the reach R, so the field has no seams where stations come in or out of range. Stations are bucketed by R / 2 so a
// cell only looks at the 5 × 5 buckets around it. The colours (one pixel per cell, scaled up with smoothing when drawn) and
// the lines every few degrees (marching squares) come from the same grid. Worked out once per set of readings and
// size, never per paint. PURE.
import { putTemp } from "../scale/tempScale"
import { isLand, type LandMask } from "./landMask"
import { OUTLINE_H, OUTLINE_W, placeUs, type UsFit } from "./usMap"

/** A reading at a place: [longitude, latitude, °F]. */
export type PlaceTemp = readonly [number, number, number]

export interface Field { gw: number; gh: number; cell: number; values: Float32Array }

/** About how much of the outline's box is land, to space the stations for the reach. */
const LAND_SHARE = 0.6

/** The reach (drawing pixels) that gives each cell a handful of stations: about 2.2 station spacings. */
export function reachFor(fit: UsFit, stations: number): number {
  const area = LAND_SHARE * OUTLINE_W * OUTLINE_H * fit.k * fit.k
  return 2.2 * Math.sqrt(area / Math.max(1, stations))
}

export interface FieldOptions {
  /** px per cell (default 4) */
  cell?: number
  /** how far a station reaches, px (default reachFor) */
  reach?: number
  /** only these cells are worked out (1 = yes), as from cellsOnLand; the rest stay empty */
  only?: Uint8Array
}

/** The cells whose centre is on land or next to a cell that is: the ones that can show once the field is clipped to
 *  the land and scaled up smoothly. */
export function cellsOnLand(mask: LandMask, fit: UsFit, w: number, h: number, cell: number): Uint8Array {
  const gw = Math.max(1, Math.ceil(w / cell)), gh = Math.max(1, Math.ceil(h / cell))
  const land = new Uint8Array(gw * gh), out = new Uint8Array(gw * gh)
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    land[j * gw + i] = isLand(mask, ((i + 0.5) * cell - fit.ox) / fit.k, ((j + 0.5) * cell - fit.oy) / fit.k) ? 1 : 0
  }
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    let near = 0
    for (let dj = -1; dj <= 1 && !near; dj++) for (let di = -1; di <= 1 && !near; di++) {
      const jj = j + dj, ii = i + di
      if (jj >= 0 && jj < gh && ii >= 0 && ii < gw) near = land[jj * gw + ii]
    }
    out[j * gw + i] = near
  }
  return out
}

export function fieldOf(points: readonly PlaceTemp[], fit: UsFit, w: number, h: number, options: FieldOptions = {}): Field {
  const cell = options.cell ?? 4, reach = options.reach ?? reachFor(fit, points.length), only = options.only
  const gw = Math.max(1, Math.ceil(w / cell)), gh = Math.max(1, Math.ceil(h / cell))
  const values = new Float32Array(gw * gh).fill(Number.NaN)
  // stations in buckets half the reach across, laid out bucket by bucket (a counting sort) so a cell reads the 5 × 5
  // buckets around it from contiguous memory: start[b]..start[b + 1] are bucket b's stations
  const size = reach / 2, bw = Math.ceil(w / size) + 1, bh = Math.ceil(h / size) + 1
  const placed: Array<{ x: number; y: number; f: number; b: number }> = []
  const start = new Int32Array(bw * bh + 1)
  for (const [lon, lat, f] of points) {
    if (!Number.isFinite(f)) continue
    const [x, y] = placeUs(fit, lon, lat)
    if (x < -reach || y < -reach || x > w + reach || y > h + reach) continue
    const b = Math.min(bh - 1, Math.max(0, Math.floor(y / size))) * bw + Math.min(bw - 1, Math.max(0, Math.floor(x / size)))
    placed.push({ x, y, f, b })
    start[b + 1]++
  }
  for (let b = 0; b < bw * bh; b++) start[b + 1] += start[b]
  const next = start.slice(0, bw * bh)
  const xs = new Float64Array(placed.length), ys = new Float64Array(placed.length), vs = new Float64Array(placed.length)
  for (const p of placed) { const k = next[p.b]++; xs[k] = p.x; ys[k] = p.y; vs[k] = p.f }

  const r2 = reach * reach, soft = (reach * 0.18) ** 2
  // only the cells over the outline can show; the rest stay empty
  const x0 = Math.max(0, Math.floor(fit.ox / cell)), x1 = Math.min(gw - 1, Math.ceil((fit.ox + OUTLINE_W * fit.k) / cell))
  const y0 = Math.max(0, Math.floor(fit.oy / cell)), y1 = Math.min(gh - 1, Math.ceil((fit.oy + OUTLINE_H * fit.k) / cell))
  for (let j = y0; j <= y1; j++) {
    const y = j * cell + cell / 2, by = Math.floor(y / size)
    const row0 = Math.max(0, by - 2), row1 = Math.min(bh - 1, by + 2)
    for (let i = x0; i <= x1; i++) {
      if (only && !only[j * gw + i]) continue
      const x = i * cell + cell / 2, bx = Math.floor(x / size)
      const col0 = Math.max(0, bx - 2), col1 = Math.min(bw - 1, bx + 2)
      let sw = 0, sv = 0
      for (let row = row0; row <= row1; row++) {
        // one row of buckets is one run of stations
        for (let k = start[row * bw + col0], end = start[row * bw + col1 + 1]; k < end; k++) {
          const dx = xs[k] - x, dy = ys[k] - y, d2 = dx * dx + dy * dy
          if (d2 >= r2) continue
          const taper = 1 - d2 / r2, wt = (taper * taper) / (d2 + soft)
          sw += wt; sv += wt * vs[k]
        }
      }
      if (sw > 0) values[j * gw + i] = sv / sw
    }
  }
  return { gw, gh, cell, values }
}

/** The field's colours, one pixel per cell (RGBA), transparent where it has no value. */
export function fieldPixels(f: Field): Uint8ClampedArray {
  const out = new Uint8ClampedArray(f.gw * f.gh * 4)
  for (let k = 0; k < f.values.length; k++) if (!Number.isNaN(f.values[k])) putTemp(out, k * 4, f.values[k])
  return out
}

/** The field's value at a drawing pixel, blended from the four cells around it; null off the field. */
export function valueAt(f: Field, x: number, y: number): number | null {
  const gx = x / f.cell - 0.5, gy = y / f.cell - 0.5
  const i = Math.floor(gx), j = Math.floor(gy)
  if (i < 0 || j < 0 || i >= f.gw - 1 || j >= f.gh - 1) return null
  const tx = gx - i, ty = gy - j
  const a = f.values[j * f.gw + i], b = f.values[j * f.gw + i + 1], c = f.values[(j + 1) * f.gw + i], d = f.values[(j + 1) * f.gw + i + 1]
  if ([a, b, c, d].some(Number.isNaN)) return null
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty
}

/** Segment ends for each marching-squares case, as pairs of the cell's edges: 0 top, 1 right, 2 bottom, 3 left. The two
 *  saddles (5 and 10) are split the same way every time, which is enough for lines this fine. */
const CASES: ReadonlyArray<readonly number[]> = [
  [], [3, 2], [2, 1], [3, 1], [0, 1], [3, 0, 2, 1], [0, 2], [3, 0],
  [3, 0], [0, 2], [3, 2, 0, 1], [0, 1], [3, 1], [2, 1], [3, 2], [],
]

/** The field's lines every `step` degrees, as segments [x1, y1, x2, y2, ...] in drawing pixels, by level. One pass over
 *  the cells: each cell adds a segment for every level its four corners straddle. */
export function isolines(f: Field, step: number): Map<number, number[]> {
  const { gw, gh, cell, values } = f
  const out = new Map<number, number[]>()
  for (let j = 0; j < gh - 1; j++) {
    for (let i = 0; i < gw - 1; i++) {
      const a = values[j * gw + i], b = values[j * gw + i + 1], c = values[(j + 1) * gw + i + 1], d = values[(j + 1) * gw + i]
      if (Number.isNaN(a) || Number.isNaN(b) || Number.isNaN(c) || Number.isNaN(d)) continue
      const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d)
      for (let level = Math.ceil(lo / step) * step; level < hi; level += step) {
        const idx = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (d > level ? 1 : 0)
        const edges = CASES[idx]
        if (!edges.length) continue
        const x0 = i * cell + cell / 2, y0 = j * cell + cell / 2
        const t = (p: number, q: number): number => (level - p) / (q - p)
        const at = (e: number): [number, number] =>
          e === 0 ? [x0 + t(a, b) * cell, y0] : e === 1 ? [x0 + cell, y0 + t(b, c) * cell] : e === 2 ? [x0 + t(d, c) * cell, y0 + cell] : [x0, y0 + t(a, d) * cell]
        let segs = out.get(level)
        if (!segs) out.set(level, (segs = []))
        for (let s = 0; s < edges.length; s += 2) {
          const [ax, ay] = at(edges[s]), [bx, by] = at(edges[s + 1])
          segs.push(ax, ay, bx, by)
        }
      }
    }
  }
  return out
}
