// The map's drawing. The base (the land, the temperature field on the fixed scale with its lines every 10°, the coast
// and the state borders) is drawn into a canvas of its own when the field or the size changes: the field's cells go
// into an ImageData one pixel per cell, which is scaled up with smoothing and clipped to the land. Each paint lays the
// base down and draws the marks over it. Lines are one pixel; text is 12 px or more.
import { font, INK, MARKET, moneyColor, RAIN, SOFT } from "../scale/palette"
import { tempColor } from "../scale/tempScale"
import { dropPath, roundRect } from "../tiles/tilesPaint"
import { fieldPixels, type Field } from "./field"
import { LINE_H, type MapMark } from "./mapModel"
import { usPaths, type UsFit } from "./usMap"

const LAND = "#10141b"
const SHADE = "rgba(6,8,12,"

/** Draws the base into `base`, sized w × h CSS pixels at `dpr`. */
export function renderBase(base: HTMLCanvasElement, w: number, h: number, dpr: number, fit: UsFit, field: Field | null, lines: ReadonlyMap<number, number[]> | null): void {
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr)
  if (base.width !== pw || base.height !== ph) { base.width = pw; base.height = ph }
  const ctx = base.getContext("2d")
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const { land, coast, borders } = usPaths()
  ctx.save()
  ctx.translate(fit.ox, fit.oy)
  ctx.scale(fit.k, fit.k)
  ctx.fillStyle = LAND
  ctx.fill(land)
  if (field) {
    ctx.clip(land)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const cells = document.createElement("canvas")
    cells.width = field.gw
    cells.height = field.gh
    cells.getContext("2d")?.putImageData(new ImageData(fieldPixels(field), field.gw, field.gh), 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = "high"
    ctx.globalAlpha = 0.92
    ctx.drawImage(cells, 0, 0, field.gw * field.cell, field.gh * field.cell)
    ctx.globalAlpha = 1
    ctx.lineWidth = 1
    for (const [level, segs] of lines ?? []) {
      ctx.beginPath()
      for (let s = 0; s < segs.length; s += 4) { ctx.moveTo(segs[s], segs[s + 1]); ctx.lineTo(segs[s + 2], segs[s + 3]) }
      ctx.strokeStyle = level % 50 === 0 ? `${SHADE}.62)` : `${SHADE}.3)`
      ctx.stroke()
    }
  }
  ctx.restore()
  ctx.save()
  ctx.translate(fit.ox, fit.oy)
  ctx.scale(fit.k, fit.k)
  ctx.lineWidth = 1 / fit.k
  ctx.strokeStyle = field ? `${SHADE}.5)` : "rgba(255,255,255,.1)"
  ctx.stroke(borders)
  ctx.strokeStyle = field ? `${SHADE}.9)` : "rgba(160,170,185,.4)"
  ctx.stroke(coast)
  ctx.restore()
}

/** A one-pixel ring in `color` over a three-pixel dark halo. */
function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.lineWidth = 3
  ctx.strokeStyle = "rgba(6,8,12,.55)"
  ctx.stroke()
  ctx.lineWidth = 1
  ctx.strokeStyle = color
  ctx.stroke()
}

function station(ctx: CanvasRenderingContext2D, m: MapMark, implied: boolean): void {
  ctx.beginPath()
  if (implied && m.implied != null) {
    ctx.arc(m.x, m.y, 5, 0, Math.PI * 2)
    ctx.fillStyle = tempColor(m.implied)
    ctx.fill()
    ctx.strokeStyle = MARKET
    ctx.stroke()
    return
  }
  ctx.arc(m.x, m.y, 2.6, 0, Math.PI * 2)
  ctx.fillStyle = "rgba(6,8,12,.9)"
  ctx.fill()
  ctx.strokeStyle = "rgba(255,255,255,.9)"
  ctx.stroke()
}

/** Lays down the base and draws the marks over it. `implied` draws each city's dot in the colour of the high its market
 *  implies (tomorrow's map). */
export function paintMap(ctx: CanvasRenderingContext2D, w: number, h: number, base: HTMLCanvasElement | null, marks: readonly MapMark[], implied: boolean): void {
  ctx.clearRect(0, 0, w, h)
  if (base && base.width > 0) ctx.drawImage(base, 0, 0, w, h)
  for (const m of marks) {
    // each ring and circle sits on a thin dark halo, so its colour reads over any colour of the field
    if (m.settledCents != null) ring(ctx, m.x, m.y, Math.max(m.radius, 5) + 4, moneyColor(m.settledCents))
    if (m.radius > 0) {
      const share = m.costCents > 0 ? Math.min(1, (Math.abs(m.openCents) / m.costCents) * 4) : 0
      ctx.beginPath()
      ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2)
      ctx.fillStyle = "rgba(6,8,12,.55)"
      ctx.fill()
      ctx.fillStyle = m.openCents > 0.5 ? `rgba(134,239,172,${0.14 + 0.4 * share})` : m.openCents < -0.5 ? `rgba(253,164,175,${0.14 + 0.4 * share})` : "rgba(150,158,172,.18)"
      ctx.fill()
      ring(ctx, m.x, m.y, m.radius, moneyColor(m.openCents))
    }
  }
  ctx.lineWidth = 1
  for (const m of marks) {
    station(ctx, m, implied)
    if (m.wet) {
      dropPath(ctx, m.x + 9, m.y - 3)
      ctx.fillStyle = RAIN
      ctx.fill()
      ctx.strokeStyle = "rgba(6,8,12,.85)"
      ctx.stroke()
    }
  }
  ctx.font = font(12)
  ctx.textBaseline = "alphabetic"
  ctx.textAlign = "left"
  for (const m of marks) {
    const l = m.label
    if (!l) continue
    if (l.leader) {
      ctx.strokeStyle = "rgba(255,255,255,.4)"
      ctx.beginPath()
      ctx.moveTo(m.x + (m.radius > 0 ? m.radius : 3), m.y)
      ctx.lineTo(l.x, l.y + l.h / 2)
      ctx.stroke()
    }
    roundRect(ctx, l, 5)
    ctx.fillStyle = "rgba(8,10,15,.84)"
    ctx.fill()
    l.lines.forEach((line, i) => {
      ctx.font = font(12, line.style === "name" ? 600 : 400)
      ctx.fillStyle = line.style === "name" ? INK : line.style === "money" ? moneyColor(line.cents) : SOFT
      ctx.fillText(line.s, l.x + 6, l.y + 3 + LINE_H * (i + 1) - 3)
    })
  }
}
