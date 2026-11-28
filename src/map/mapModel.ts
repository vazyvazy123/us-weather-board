// The map's marks: each city at its place, a circle sized by the money you have at risk there and filled by how it
// stands now, a ring for your last 7 days' settled result, a raindrop where it rains now, and on tomorrow's map the high
// its market implies. Labels go only to the cities you bet in, placed clear of the circles and of each other; the
// crowded north-east's go to a column out at sea with a leader line each. Also where the map sits in the drawing. PURE.
import type { Box } from "./usMap"
import { fitUs, placeUs, type UsFit } from "./usMap"
import type { CityTile } from "../tiles/cityModel"
import { overlaps, type Measure } from "../tiles/tileLayout"
import { dollarsText, moneyText } from "../text/words"

export interface LabelLine { s: string; style: "name" | "money" | "soft"; cents: number }
export interface MapLabel extends Box { lines: LabelLine[]; leader: boolean }

export interface MapMark {
  id: string
  name: string
  x: number
  y: number
  openCents: number
  costCents: number
  /** the money circle's radius, px; 0 without open positions */
  radius: number
  /** your settled result over the last 7 days; null with no bets settled */
  settledCents: number | null
  wet: boolean
  /** the temperature the city's high ladder implies (the day shown) */
  implied: number | null
  label: MapLabel | null
}

export const LINE_H = 15
const LABEL_PAD = 6

/** The money circle's radius for a cost at risk (¢): its area grows with the money; 0 without any. */
export const moneyRadius = (costCents: number): number => (costCents > 0 ? 5 + 3.4 * Math.sqrt(costCents / 100) : 0)

/** A city in the crowded north-east, whose label goes to the column at sea. */
export const isNorthEast = (lon: number, lat: number): boolean => lon > -78 && lat > 38.4

/** Where the map sits in a drawing w × h: as large as fits, leaving room at the right for the column of labels at sea. */
export function mapFit(w: number, h: number): UsFit {
  const pad = Math.max(12, Math.min(28, w * 0.015))
  const room = Math.max(110, Math.min(200, w * 0.11))
  return fitUs({ x: pad, y: pad, w: w - 2 * pad - room, h: h - 2 * pad }, 0)
}

function labelLines(m: MapMark): LabelLine[] {
  if (m.radius > 0) {
    const lines: LabelLine[] = [
      { s: m.name, style: "name", cents: 0 },
      { s: `${moneyText(m.openCents)} now · ${dollarsText(m.costCents)} at risk`, style: "money", cents: m.openCents },
    ]
    if (m.settledCents != null) lines.push({ s: `${moneyText(m.settledCents)} last 7 days`, style: "soft", cents: m.settledCents })
    return lines
  }
  return [{ s: `${m.name}  ${moneyText(m.settledCents ?? 0)} · 7 days`, style: "soft", cents: m.settledCents ?? 0 }]
}

/** Every city's mark, with the labels of the cities you bet in placed in `area` (`measure` gives a text's width at 12 px). */
export function mapMarks(tiles: readonly CityTile[], fit: UsFit, area: Box, measure: Measure): MapMark[] {
  const marks = tiles.map((t): MapMark => {
    const [x, y] = placeUs(fit, t.lon, t.lat)
    return {
      id: t.id, name: t.name, x, y, openCents: t.openCents, costCents: t.costCents, radius: moneyRadius(t.costCents),
      settledCents: t.settledBets ? t.settledCents : null, wet: t.wet, implied: t.high.expected, label: null,
    }
  })
  placeLabels(marks, tiles, fit, area, measure)
  return marks
}

function placeLabels(marks: MapMark[], tiles: readonly CityTile[], fit: UsFit, area: Box, measure: Measure): void {
  const where = new Map(tiles.map((t) => [t.id, t]))
  const ne = (m: MapMark): boolean => { const t = where.get(m.id); return t != null && isNorthEast(t.lon, t.lat) }
  const taken: Box[] = marks.map((m) => { const r = Math.max(m.radius, 3) + 4; return { x: m.x - r, y: m.y - r, w: 2 * r, h: 2 * r } })
  const clear = (b: Box): boolean => !taken.some((o) => overlaps(o, b, 2))
  const fits = (b: Box): boolean => b.x >= area.x + 4 && b.y >= area.y + 4 && b.x + b.w <= area.x + area.w - 4 && b.y + b.h <= area.y + area.h - 4
  const [seaX0, seaY0] = placeUs(fit, -69.2, 42.6)
  let seaY = seaY0
  const bet = marks.filter((m) => m.radius > 0 || m.settledCents != null)
  const order = [...bet.filter(ne).sort((a, b) => a.y - b.y), ...bet.filter((m) => !ne(m)).sort((a, b) => b.radius - a.radius || a.y - b.y)]
  for (const m of order) {
    const lines = labelLines(m)
    const w = Math.ceil(Math.max(...lines.map((l) => measure(l.s, 12, l.style === "name" ? 600 : 400)))) + 2 * LABEL_PAD
    const h = lines.length * LINE_H + 6
    let box: Box | null = null
    if (!ne(m)) {
      for (const gap of [6, 14, 26]) {
        const r = Math.max(m.radius, 4) + gap
        const spots: Array<[number, number]> = [[r, -h / 2], [-r - w, -h / 2], [-w / 2, -r - h], [-w / 2, r], [r, -h], [r, 0], [-r - w, -h], [-r - w, 0]]
        box = spots.map(([dx, dy]) => ({ x: m.x + dx, y: m.y + dy, w, h })).find((b) => clear(b) && fits(b)) ?? null
        if (box) break
      }
      if (!box) continue
    }
    const leader = !box
    if (!box) {
      box = { x: Math.min(seaX0 + 8, area.x + area.w - w - 4), y: seaY, w, h }
      while (!clear(box) && box.y < area.y + area.h - h) box = { ...box, y: box.y + 4 }
      seaY = box.y + h + 8
    }
    taken.push(box)
    m.label = { ...box, lines, leader }
  }
}

/** The mark nearest a point within reach of its circle, if any. */
export function markAt(marks: readonly MapMark[], x: number, y: number): MapMark | null {
  let best: MapMark | null = null, bestD = Infinity
  for (const m of marks) {
    const d = Math.hypot(m.x - x, m.y - y), reach = Math.max(m.radius, 7) + 5
    if (d <= reach && d < bestD) { best = m; bestD = d }
  }
  return best
}
