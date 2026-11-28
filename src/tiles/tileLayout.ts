// One tile laid out as a list of things to draw (a display list) and the places a pointer can find, worked out apart
// from any canvas so its geometry can be tested. A tile holds the city's name and local time, its high and low ladders
// side by side (temperature up; each bracket a bar as long as its price and coloured by its temperature, against the
// station's reading so far, the market's implied temperature and the forecast, with your positions and orders in a lane
// at the right), and the rain at its foot. Every label is placed clear of every other: two labels that would touch are
// moved apart or the less important one is left out. PURE.
import { clockText } from "../demo/localTime"
import { bracketSpan } from "../market/brackets"
import type { Box } from "../map/usMap"
import { FAINT, FORECAST, GROUND, INK, MARKET, moneyColor, READ, SOFT, YOU } from "../scale/palette"
import { tempColor } from "../scale/tempScale"
import { centsText, moneyText } from "../text/words"
import type { CityTile, HeldMark, OrderMark, TileLadder } from "./cityModel"

export type Measure = (s: string, size: number, weight: number) => number

export interface TextItem {
  kind: "text"
  s: string
  x: number
  y: number
  size: number
  weight: number
  color: string
  align: "left" | "right" | "center"
  spacing: number
  /** the ink's box, for keeping labels apart */
  box: Box
}

export type Item =
  | { kind: "frame"; box: Box; strong: boolean }
  | TextItem
  | { kind: "rect"; x: number; y: number; w: number; h: number; color: string }
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number; color: string; dash: boolean }
  | { kind: "dot"; x: number; y: number; r: number; fill: string | null; ring: string | null }
  | { kind: "diamond"; x: number; y: number; r: number; color: string }
  | { kind: "drop"; x: number; y: number; filled: boolean }

/** A place the pointer can find: a bracket of one ladder, or (ladder and index null) the tile itself. */
export interface Hit { box: Box; cityId: string; ladder: "high" | "low" | null; index: number | null }

export interface TileLayout { id: string; items: Item[]; hits: Hit[] }

const LINE_GAP = 13
const AXIS_LINE = "rgba(255,255,255,.16)"

export function textItem(measure: Measure, s: string, x: number, y: number, size: number, weight: number, color: string,
  align: TextItem["align"] = "left", spacing = 0): TextItem {
  const w = measure(s, size, weight) + spacing * Math.max(0, s.length - 1)
  const left = align === "left" ? x : align === "right" ? x - w : x - w / 2
  return { kind: "text", s, x, y, size, weight, color, align, spacing, box: { x: left, y: y - size * 0.8, w, h: size * 1.05 } }
}

export const overlaps = (a: Box, b: Box, margin = 0): boolean =>
  a.x < b.x + b.w + margin && b.x < a.x + a.w + margin && a.y < b.y + b.h + margin && b.y < a.y + a.h + margin

export const inside = (inner: Box, outer: Box): boolean =>
  inner.x >= outer.x - 0.01 && inner.y >= outer.y - 0.01 && inner.x + inner.w <= outer.x + outer.w + 0.01 && inner.y + inner.h <= outer.y + outer.h + 0.01

/** The dot for a position: larger for more contracts, within the lane's spacing. */
export const markRadius = (contracts: number): number => Math.min(4.3, 1.6 + 0.35 * Math.sqrt(contracts))

/** Spreads wanted positions (sorted top to bottom) at least `gap` apart within [lo, hi]: pushed down where they crowd,
 *  then back up from the last one where that ran past `hi`. */
export function spread(wanted: readonly number[], gap: number, lo: number, hi: number): number[] {
  const out = wanted.map((y) => Math.min(hi, Math.max(lo, y)))
  for (let i = 1; i < out.length; i++) out[i] = Math.max(out[i], out[i - 1] + gap)
  for (let i = out.length - 1; i >= 0; i--) out[i] = Math.min(out[i], i === out.length - 1 ? hi : out[i + 1] - gap)
  return out
}

function marksIn(items: Item[], held: readonly HeldMark[], orders: readonly OrderMark[], x: number, y: number): number {
  let n = 0
  for (const m of held) items.push({ kind: "dot", x: x + 10 * n++, y, r: markRadius(m.contracts), fill: moneyColor(m.pnlCents), ring: YOU })
  for (let k = 0; k < orders.length; k++) items.push({ kind: "dot", x: x + 10 * n++, y, r: 2.6, fill: null, ring: YOU })
  return n
}

/** One ladder in its column: the caption, the brackets, the reading, the market's temperature, the forecast, your marks. */
function layoutLadder(l: TileLadder, col: Box, now: number | null, cityId: string, measure: Measure, items: Item[], hits: Hit[]): void {
  items.push(textItem(measure, l.kind === "high" ? "HIGH" : "LOW", col.x, col.y + 11, 12, 400, FAINT, "left", 1.2))
  const top = col.y + 22, bottom = col.y + col.h - 2, h = bottom - top
  const spans = l.brackets.map(bracketSpan)
  let lo = Math.min(...spans.map((s) => s[0])), hi = Math.max(...spans.map((s) => s[1]))
  // the scale holds the brackets, and the reading, the market's temperature and the forecast when they are near
  const near = [l.running, l.expected, l.forecast].filter((v): v is number => v != null && v > lo - 6 && v < hi + 6)
  lo = Math.min(lo, ...near) - 0.3
  hi = Math.max(hi, ...near) + 0.3
  const px = Math.min(11, (h - 4) / (hi - lo)), mid = (lo + hi) / 2
  const yAt = (f: number): number => top + h / 2 - (f - mid) * px
  const y = (f: number): number => Math.min(bottom - 2, Math.max(top + 2, yAt(f)))

  const lefts: Array<{ y: number; s: string; color: string; weight: number }> = []
  if (l.running != null) lefts.push({ y: y(l.running), s: l.running.toFixed(1), color: READ, weight: 600 })
  if (l.expected != null) lefts.push({ y: y(l.expected), s: l.expected.toFixed(1), color: MARKET, weight: 500 })
  lefts.sort((a, b) => a.y - b.y)
  const labelW = Math.max(measure("00.0", 12, 600), ...lefts.map((a) => measure(a.s, 12, a.weight)))
  const axis = Math.round(col.x + Math.min(46, Math.max(30, labelW + 9))) + 0.5
  const laneCount = Math.max(0, ...l.brackets.map((b) => b.held.length + b.orders.length))
  const laneW = laneCount ? laneCount * 10 + 2 : 0, laneX = col.x + col.w - laneW + 5
  const barX = axis + 1.5, priceW = measure("99¢", 12, 400) + 6
  const barMax = Math.max(6, col.x + col.w - laneW - priceW - barX)
  items.push({ kind: "line", x1: axis, y1: y(hi), x2: axis, y2: y(lo), color: AXIS_LINE, dash: false })

  const prices: Array<{ p: number; x: number; ym: number }> = []
  l.brackets.forEach((b, k) => {
    const [a, z] = spans[k]
    const y0 = y(z) + 0.75, y1 = y(a) - 0.75, ym = (y0 + y1) / 2
    hits.push({ box: { x: col.x, y: y0 - 0.75, w: col.w, h: Math.max(3, y1 - y0 + 1.5) }, cityId, ladder: l.kind, index: k })
    if (b.p != null && y1 - y0 > 0.5) {
      const len = 3 + (barMax - 3) * Math.pow(b.p / 100, 0.6)
      items.push({ kind: "rect", x: barX, y: y0, w: len, h: y1 - y0, color: tempColor((a + z) / 2, 0.22 + 0.78 * Math.sqrt(b.p / 100)) })
      if (b.p >= 15) prices.push({ p: b.p, x: barX + len + 4, ym })
    }
    marksIn(items, b.held, b.orders, laneX, ym)
  })

  // prices, likeliest first, each only where it clears the ones placed and stays left of the marks
  const placed: TextItem[] = []
  for (const c of [...prices].sort((u, v) => v.p - u.p)) {
    const t = textItem(measure, `${Math.round(c.p)}¢`, c.x, c.ym + 4, 12, 400, SOFT)
    if (t.box.x + t.box.w > col.x + col.w - laneW || placed.some((o) => overlaps(o.box, t.box, 1))) continue
    placed.push(t)
  }
  items.push(...placed)

  items.push({ kind: "line", x1: axis - 7, y1: Math.round(y(l.forecast)) + 0.5, x2: axis + 7, y2: Math.round(y(l.forecast)) + 0.5, color: FORECAST, dash: true })
  if (l.running != null) {
    // the reading so far, across the bars, stopping short of a price it would run through
    const yy = Math.round(y(l.running)) + 0.5
    const blocking = placed.filter((p) => yy > p.box.y - 1 && yy < p.box.y + p.box.h + 1).map((p) => p.box.x - 3)
    items.push({ kind: "line", x1: axis - 3, y1: yy, x2: Math.min(barX + barMax, ...blocking), y2: yy, color: READ, dash: false })
  }
  if (l.expected != null) items.push({ kind: "diamond", x: axis, y: y(l.expected), r: 4, color: MARKET })
  // the reading now, only where it falls on the scale (an afternoon reading is often far above the day's low)
  if (now != null && yAt(now) >= top && yAt(now) <= bottom) items.push({ kind: "dot", x: axis, y: yAt(now), r: 2.6, fill: GROUND, ring: "rgba(255,255,255,.9)" })

  const ys = spread(lefts.map((a) => a.y), LINE_GAP, top + 6, bottom - 4)
  lefts.forEach((a, i) => items.push(textItem(measure, a.s, axis - 7, ys[i] + 4, 12, a.weight, a.color, "right")))
}

/** The foot of a tile: a raindrop (filled while it rains), the rain market in words, your marks on it, your money. */
function layoutFoot(t: CityTile, box: Box, measure: Measure, items: Item[]): void {
  const footY = box.y + box.h - 10
  items.push({ kind: "drop", x: box.x + 15, y: footY, filled: t.wet })
  const right = box.x + box.w - 12
  const money = t.positions > 0 ? textItem(measure, moneyText(t.openCents), right, footY, 12, 600, moneyColor(t.openCents), "right") : null
  const price = t.rain.p == null ? "no price" : centsText(Math.round(t.rain.p))
  const state = t.wet ? "raining" : t.rainedToday ? "rained today" : "dry"
  const room = money ? money.box.x - 10 : right
  const text = [`${state} · rain ${price}`, `rain ${price}`].map((s) => textItem(measure, s, box.x + 25, footY, 12, 400, t.wet ? INK : SOFT))
    .find((c) => c.box.x + c.box.w <= room)
  if (text) {
    items.push(text)
    const marks = t.rain.held.length + t.rain.orders.length
    if (text.box.x + text.box.w + 8 + 10 * marks <= room) marksIn(items, t.rain.held, t.rain.orders, text.box.x + text.box.w + 9, footY - 4)
  }
  if (money) items.push(money)
}

export function layoutTile(t: CityTile, box: Box, measure: Measure): TileLayout {
  const items: Item[] = [{ kind: "frame", box, strong: t.positions > 0 }], hits: Hit[] = []
  const name = textItem(measure, t.name, box.x + 12, box.y + 20, 13, 600, INK)
  items.push(name)
  const clock = textItem(measure, clockText(t.nowAtMs, t.tz), box.x + box.w - 12, box.y + 20, 12, 400, FAINT, "right")
  if (!overlaps(name.box, clock.box, 8)) items.push(clock)
  const body = { x: box.x + 10, y: box.y + 30, w: box.w - 20, h: box.h - 30 - 24 }
  const colW = (body.w - 12) / 2
  const now = t.high.day === "today" ? t.now : null
  layoutLadder(t.high, { x: body.x, y: body.y, w: colW, h: body.h }, now, t.id, measure, items, hits)
  layoutLadder(t.low, { x: body.x + colW + 12, y: body.y, w: colW, h: body.h }, now, t.id, measure, items, hits)
  layoutFoot(t, box, measure, items)
  hits.push({ box, cityId: t.id, ladder: null, index: null })
  return { id: t.id, items, hits }
}

/** What the pointer is over: a bracket first, else a tile, else nothing. */
export function hitAt(layouts: readonly TileLayout[], x: number, y: number): Hit | null {
  for (const l of layouts) {
    const tile = l.hits[l.hits.length - 1]
    if (!tile || x < tile.box.x || x > tile.box.x + tile.box.w || y < tile.box.y || y > tile.box.y + tile.box.h) continue
    return l.hits.find((h) => x >= h.box.x && x <= h.box.x + h.box.w && y >= h.box.y && y <= h.box.y + h.box.h) ?? tile
  }
  return null
}
