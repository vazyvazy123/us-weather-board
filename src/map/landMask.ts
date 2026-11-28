// Which points of the outline are land: the states' rings rasterised once into a grid of cells (nonzero winding, the
// rule the canvas fills the land with), so a point can be tested in constant time. Used to sample the generated weather
// stations inside the lower 48. PURE.
import { OUTLINE_H, OUTLINE_W, ringPoints } from "./usMap"

export interface LandMask { cell: number; cols: number; rows: number; land: Uint8Array }

/** Rasterises the rings at `cell` outline units per cell: a cell is land when its centre is inside. */
export function buildLandMask(cell = 2): LandMask {
  const cols = Math.ceil(OUTLINE_W / cell), rows = Math.ceil(OUTLINE_H / cell)
  const land = new Uint8Array(cols * rows)
  const rings = ringPoints()
  const crossings: Array<[number, number]> = []
  for (let r = 0; r < rows; r++) {
    const y = (r + 0.5) * cell
    crossings.length = 0
    for (const ring of rings) {
      for (let i = 0; i + 3 < ring.length; i += 2) {
        const y0 = ring[i + 1], y1 = ring[i + 3]
        // half-open on y so a vertex on the scanline is counted once
        if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
          const x = ring[i] + ((y - y0) / (y1 - y0)) * (ring[i + 2] - ring[i])
          crossings.push([x, y1 > y0 ? 1 : -1])
        }
      }
    }
    crossings.sort((a, b) => a[0] - b[0])
    let winding = 0
    for (let k = 0; k < crossings.length - 1; k++) {
      winding += crossings[k][1]
      if (winding === 0) continue
      const from = Math.max(0, Math.ceil(crossings[k][0] / cell - 0.5)), to = Math.min(cols - 1, Math.floor(crossings[k + 1][0] / cell - 0.5))
      for (let c = from; c <= to; c++) land[r * cols + c] = 1
    }
  }
  return { cell, cols, rows, land }
}

/** Whether a point in the outline's units is inside the states' rings, exactly (nonzero winding over every edge): slow,
 *  for checks; the mask answers the same question in constant time to within a cell. */
export function insideOutline(x: number, y: number): boolean {
  let winding = 0
  for (const ring of ringPoints()) {
    for (let i = 0; i + 3 < ring.length; i += 2) {
      const y0 = ring[i + 1], y1 = ring[i + 3]
      if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
        if (ring[i] + ((y - y0) / (y1 - y0)) * (ring[i + 2] - ring[i]) > x) winding += y1 > y0 ? 1 : -1
      }
    }
  }
  return winding !== 0
}

/** Whether a point in the outline's units is on land, by the mask's cell. */
export function isLand(mask: LandMask, x: number, y: number): boolean {
  const c = Math.floor(x / mask.cell), r = Math.floor(y / mask.cell)
  if (c < 0 || r < 0 || c >= mask.cols || r >= mask.rows) return false
  return mask.land[r * mask.cols + c] === 1
}
