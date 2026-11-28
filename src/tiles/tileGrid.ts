// Where the tiles go: the cities in rows by latitude (north first), each row west to east, so the grid reads like a
// rough map; six columns on a wide screen, fewer on a narrow one. PURE.
import type { City } from "../demo/cities"
import type { Box } from "../map/usMap"

export interface TileBox extends Box { id: string }

export const TILE_GAP = 10
/** below this height a tile cannot hold its two ladders legibly, so the grid grows and the page scrolls */
export const MIN_TILE_H = 196

/** Columns for a drawing `width` px wide. */
export function columnsFor(width: number): number {
  if (width >= 1180) return 6
  if (width >= 800) return 4
  if (width >= 600) return 3
  return 2
}

/** The cities' ids in rows: sorted north to south, cut into rows of `cols`, each row sorted west to east. */
export function tileRows(cities: readonly City[], cols: number): string[][] {
  const byLat = [...cities].sort((a, b) => b.lat - a.lat)
  const rows: string[][] = []
  for (let i = 0; i < byLat.length; i += cols) rows.push(byLat.slice(i, i + cols).sort((a, b) => a.lon - b.lon).map((c) => c.id))
  return rows
}

/** Each tile's box in `area`: equal columns and rows with a gap between, whole pixels. */
export function tileBoxes(area: Box, rows: readonly (readonly string[])[], cols: number, gap = TILE_GAP): TileBox[] {
  const w = (area.w - gap * (cols - 1)) / cols, h = (area.h - gap * (rows.length - 1)) / rows.length
  return rows.flatMap((row, r) => row.map((id, c) => ({
    id, x: Math.round(area.x + c * (w + gap)), y: Math.round(area.y + r * (h + gap)), w: Math.floor(w), h: Math.floor(h),
  })))
}

/** The height the tiles need in a drawing `width` wide that is `height` tall: the height itself, or more so each tile
 *  keeps its minimum. */
export function tilesHeight(width: number, height: number, cities: number, pad: number): number {
  const cols = columnsFor(width), rows = Math.ceil(cities / cols)
  return Math.max(height, rows * MIN_TILE_H + (rows - 1) * TILE_GAP + 2 * pad)
}
