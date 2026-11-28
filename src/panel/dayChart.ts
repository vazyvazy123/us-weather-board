// The city panel's chart: the station's readings over the last 30 hours (dots in their temperature's colour, the day's
// high and low so far ringed in white), the temperature the market implied for the day shown as it moved (gold), and
// the forecast high and low for that day (dashed, across the day). Time runs left to right from 30 hours ago to the end
// of the day shown; local midnights are dashed, now is a solid line. The frame is worked out apart from the canvas.
import { clockText, localDate, midnightOf } from "../demo/localTime"
import type { Reading } from "../demo/weather"
import { FAINT, font, FORECAST, MARKET, READ, SOFT } from "../scale/palette"
import { tempColor } from "../scale/tempScale"
import { spread } from "../tiles/tileLayout"

export interface DayChartInput {
  tz: string
  atMs: number
  path: readonly Reading[]
  /** the day shown, and its local midnights */
  dayStartMs: number
  dayEndMs: number
  /** the extremes so far today (null on tomorrow's chart) */
  high: Reading | null
  low: Reading | null
  forecast: { high: number; low: number }
  expectedHigh: readonly Reading[]
  expectedLow: readonly Reading[]
}

export interface ChartFrame {
  left: number
  right: number
  top: number
  bottom: number
  t0: number
  t1: number
  lo: number
  hi: number
  ticks: number[]
  /** local midnights inside the window, with the day they begin */
  midnights: Array<{ ms: number; label: string }>
}

const HOUR = 3_600_000
const WEEKDAY = new Map<string, Intl.DateTimeFormat>()

function weekday(ms: number, tz: string): string {
  let f = WEEKDAY.get(tz)
  if (!f) WEEKDAY.set(tz, (f = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" })))
  return f.format(ms)
}

export function chartFrame(input: DayChartInput, w: number, h: number): ChartFrame {
  const t0 = input.atMs - 30 * HOUR, t1 = input.dayEndMs
  const values = [...input.path.map((r) => r[1]), ...input.expectedHigh.map((r) => r[1]), ...input.expectedLow.map((r) => r[1]), input.forecast.high, input.forecast.low]
  const lo = Math.floor(Math.min(...values) - 1.5), hi = Math.ceil(Math.max(...values) + 1.5)
  const step = hi - lo > 40 ? 10 : 5
  const ticks: number[] = []
  for (let f = Math.ceil(lo / step) * step; f <= hi; f += step) ticks.push(f)
  // every local midnight between t0 and t1, found by date so a clock change cannot skip one
  const first = localDate(t0, input.tz)
  const midnights = [1, 2, 3, 4].map((k) => midnightOf(first, input.tz, k)).filter((ms) => ms > t0 && ms < t1)
    .map((ms) => ({ ms, label: weekday(ms + HOUR, input.tz) }))
  return { left: 32, right: w - 44, top: 8, bottom: h - 22, t0, t1, lo, hi, ticks, midnights }
}

export const xOf = (f: ChartFrame, ms: number): number => f.left + ((ms - f.t0) / (f.t1 - f.t0)) * (f.right - f.left)
export const yOf = (f: ChartFrame, v: number): number => f.top + ((f.hi - v) / (f.hi - f.lo)) * (f.bottom - f.top)

/** The value labels at the right edge: the forecast and the market's latest, kept 13 px apart. */
export function endLabels(input: DayChartInput, f: ChartFrame): Array<{ s: string; color: string; y: number }> {
  const want = [
    { s: `${input.forecast.high}°`, color: FORECAST, y: yOf(f, input.forecast.high) },
    { s: `${input.forecast.low}°`, color: FORECAST, y: yOf(f, input.forecast.low) },
  ]
  const last = (r: readonly Reading[]): number | null => (r.length ? r[r.length - 1][1] : null)
  for (const v of [last(input.expectedHigh), last(input.expectedLow)]) if (v != null) want.push({ s: `${v.toFixed(1)}°`, color: MARKET, y: yOf(f, v) })
  want.sort((a, b) => a.y - b.y)
  const ys = spread(want.map((l) => l.y), 13, f.top + 4, f.bottom)
  return want.map((l, i) => ({ ...l, y: ys[i] }))
}

function polyline(ctx: CanvasRenderingContext2D, f: ChartFrame, pts: readonly Reading[]): void {
  ctx.beginPath()
  pts.forEach(([ms, v], i) => (i ? ctx.lineTo(xOf(f, ms), yOf(f, v)) : ctx.moveTo(xOf(f, ms), yOf(f, v))))
  ctx.stroke()
}

export function paintDayChart(ctx: CanvasRenderingContext2D, w: number, h: number, input: DayChartInput): void {
  const f = chartFrame(input, w, h)
  ctx.clearRect(0, 0, w, h)
  ctx.lineWidth = 1
  ctx.font = font(12)
  ctx.textBaseline = "alphabetic"
  const dayX0 = Math.max(f.left, xOf(f, input.dayStartMs)), dayX1 = xOf(f, input.dayEndMs)
  ctx.fillStyle = "rgba(255,255,255,.035)"
  ctx.fillRect(dayX0, f.top, dayX1 - dayX0, f.bottom - f.top)
  ctx.textAlign = "right"
  for (const t of f.ticks) {
    const y = Math.round(yOf(f, t)) + 0.5
    ctx.strokeStyle = "rgba(255,255,255,.06)"
    ctx.beginPath(); ctx.moveTo(f.left, y); ctx.lineTo(f.right, y); ctx.stroke()
    ctx.fillStyle = FAINT
    ctx.fillText(`${t}°`, f.left - 6, y + 4)
  }
  ctx.textAlign = "center"
  ctx.setLineDash([3, 3])
  for (const m of f.midnights) {
    const x = Math.round(xOf(f, m.ms)) + 0.5
    ctx.strokeStyle = "rgba(255,255,255,.18)"
    ctx.beginPath(); ctx.moveTo(x, f.top); ctx.lineTo(x, f.bottom); ctx.stroke()
    ctx.fillStyle = FAINT
    ctx.fillText(m.label, Math.min(f.right - 14, x + 16), h - 6)
  }
  ctx.setLineDash([4, 3])
  ctx.strokeStyle = FORECAST
  for (const v of [input.forecast.high, input.forecast.low]) {
    const y = Math.round(yOf(f, v)) + 0.5
    ctx.beginPath(); ctx.moveTo(dayX0, y); ctx.lineTo(dayX1, y); ctx.stroke()
  }
  ctx.setLineDash([])
  const nowX = Math.round(xOf(f, input.atMs)) + 0.5
  ctx.strokeStyle = "rgba(255,255,255,.35)"
  ctx.beginPath(); ctx.moveTo(nowX, f.top); ctx.lineTo(nowX, f.bottom); ctx.stroke()
  ctx.fillStyle = SOFT
  ctx.fillText("now", nowX, h - 6)
  ctx.strokeStyle = MARKET
  polyline(ctx, f, input.expectedHigh)
  polyline(ctx, f, input.expectedLow)
  ctx.strokeStyle = "rgba(255,255,255,.4)"
  polyline(ctx, f, input.path)
  for (const [ms, v] of input.path) {
    ctx.beginPath(); ctx.arc(xOf(f, ms), yOf(f, v), 1.9, 0, Math.PI * 2)
    ctx.fillStyle = tempColor(v); ctx.fill()
  }
  for (const r of [input.high, input.low]) {
    if (!r) continue
    ctx.beginPath(); ctx.arc(xOf(f, r[0]), yOf(f, r[1]), 4, 0, Math.PI * 2)
    ctx.strokeStyle = READ; ctx.stroke()
  }
  ctx.textAlign = "left"
  for (const l of endLabels(input, f)) {
    ctx.fillStyle = l.color
    ctx.fillText(l.s, f.right + 6, l.y + 4)
  }
}

/** The chart in words, for its label. */
export function chartWords(name: string, input: DayChartInput): string {
  const read = input.high && input.low ? ` Read so far today: high ${input.high[1].toFixed(1)}° at ${clockText(input.high[0], input.tz)}, low ${input.low[1].toFixed(1)}° at ${clockText(input.low[0], input.tz)}.` : ""
  return `${name}: the station's readings over the last 30 hours, the temperature the market implied for the day's high and low as it moved, and the forecast high ${input.forecast.high}° and low ${input.forecast.low}°.${read}`
}
