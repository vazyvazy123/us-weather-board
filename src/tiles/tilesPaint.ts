// Draws tiles' display lists on a canvas. Lines are one pixel, set on the half pixel so they stay sharp; text is 12 px or
// more. The font and fill are only set when they change, since setting a font is not free. Draws only when asked.
import type { Box } from "../map/usMap"
import { font, RAIN } from "../scale/palette"
import type { Item, TileLayout } from "./tileLayout"

const FRAME_FILL = "rgba(255,255,255,.025)"
const FRAME_LINE = "rgba(255,255,255,.08)"
const FRAME_STRONG = "rgba(255,255,255,.22)"

/** A canvas context that remembers its font and fill, so drawing many labels does not set them again and again. */
interface Pen { ctx: CanvasRenderingContext2D; font: string; fill: string; spacing: number }

function setFill(pen: Pen, color: string): void {
  if (pen.fill !== color) { pen.ctx.fillStyle = color; pen.fill = color }
}

function setSpacing(pen: Pen, spacing: number): void {
  if (pen.spacing === spacing) return
  const ctx = pen.ctx as CanvasRenderingContext2D & { letterSpacing?: string }
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${spacing}px`
  pen.spacing = spacing
}

export function roundRect(ctx: CanvasRenderingContext2D, b: Box, r: number): void {
  ctx.beginPath()
  ctx.moveTo(b.x + r, b.y)
  ctx.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, r)
  ctx.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, r)
  ctx.arcTo(b.x, b.y + b.h, b.x, b.y, r)
  ctx.arcTo(b.x, b.y, b.x + b.w, b.y, r)
  ctx.closePath()
}

/** A raindrop whose round foot sits on (x, y). */
export function dropPath(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath()
  ctx.moveTo(x, y - 11)
  ctx.quadraticCurveTo(x + 5.5, y - 4, x, y)
  ctx.quadraticCurveTo(x - 5.5, y - 4, x, y - 11)
  ctx.closePath()
}

function draw(pen: Pen, it: Item): void {
  const ctx = pen.ctx
  switch (it.kind) {
    case "frame": {
      roundRect(ctx, { x: it.box.x + 0.5, y: it.box.y + 0.5, w: it.box.w - 1, h: it.box.h - 1 }, 7)
      setFill(pen, FRAME_FILL)
      ctx.fill()
      ctx.strokeStyle = it.strong ? FRAME_STRONG : FRAME_LINE
      ctx.stroke()
      return
    }
    case "text": {
      const f = font(it.size, it.weight)
      if (pen.font !== f) { ctx.font = f; pen.font = f }
      setSpacing(pen, it.spacing)
      setFill(pen, it.color)
      ctx.textAlign = it.align
      ctx.fillText(it.s, it.x, it.y)
      return
    }
    case "rect":
      setFill(pen, it.color)
      ctx.fillRect(it.x, it.y, it.w, it.h)
      return
    case "line":
      ctx.strokeStyle = it.color
      if (it.dash) ctx.setLineDash([2, 2])
      ctx.beginPath()
      ctx.moveTo(it.x1, it.y1)
      ctx.lineTo(it.x2, it.y2)
      ctx.stroke()
      if (it.dash) ctx.setLineDash([])
      return
    case "dot":
      ctx.beginPath()
      ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2)
      if (it.fill) { setFill(pen, it.fill); ctx.fill() }
      if (it.ring) { ctx.strokeStyle = it.ring; ctx.stroke() }
      return
    case "diamond":
      ctx.beginPath()
      ctx.moveTo(it.x, it.y - it.r)
      ctx.lineTo(it.x + it.r, it.y)
      ctx.lineTo(it.x, it.y + it.r)
      ctx.lineTo(it.x - it.r, it.y)
      ctx.closePath()
      setFill(pen, it.color)
      ctx.fill()
      return
    case "drop":
      dropPath(ctx, it.x, it.y)
      if (it.filled) { setFill(pen, RAIN); ctx.fill() }
      ctx.strokeStyle = RAIN
      ctx.stroke()
      return
  }
}

/** Paints every tile. */
export function paintTiles(ctx: CanvasRenderingContext2D, w: number, h: number, layouts: readonly TileLayout[]): void {
  ctx.clearRect(0, 0, w, h)
  ctx.lineWidth = 1
  ctx.textBaseline = "alphabetic"
  const pen: Pen = { ctx, font: "", fill: "", spacing: -1 }
  setSpacing(pen, 0)
  for (const layout of layouts) for (const it of layout.items) draw(pen, it)
  setSpacing(pen, 0)
}
