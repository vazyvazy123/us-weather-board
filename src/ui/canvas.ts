// Canvas plumbing shared by the views: an element's size (measured again whenever it changes), a canvas sized to it at
// the device's pixel ratio, a cached text measurer, and the hover label.
import { useEffect, useState, type RefObject } from "react"
import { font } from "../scale/palette"
import type { Measure } from "../tiles/tileLayout"

export interface Size { w: number; h: number; dpr: number }

/** The element's size in CSS pixels and the device's pixel ratio; null until it has one. */
export function useElementSize(ref: RefObject<HTMLElement>): Size | null {
  const [size, setSize] = useState<Size | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = (): void => {
      const w = Math.floor(el.clientWidth), h = Math.floor(el.clientHeight), dpr = window.devicePixelRatio || 1
      setSize((s) => (w <= 0 || h <= 0 ? null : s && s.w === w && s.h === h && s.dpr === dpr ? s : { w, h, dpr }))
    }
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])
  return size
}

/** Sizes a canvas to w × h CSS pixels at `dpr` and hands back its context, drawing in CSS pixels. */
export function sizedContext(canvas: HTMLCanvasElement | null, w: number, h: number, dpr: number): CanvasRenderingContext2D | null {
  if (!canvas) return null
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr)
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph }
  canvas.style.width = `${w}px`
  canvas.style.height = `${h}px`
  const ctx = canvas.getContext("2d")
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
  return ctx
}

/** one measuring context per font, so a font is set once rather than on every measurement */
const measurers = new Map<string, CanvasRenderingContext2D | null>()
const widths = new Map<string, number>()

/** A text's width in the drawings' font, remembered once measured. */
export const measureText: Measure = (s, size, weight) => {
  const key = `${size}|${weight}|${s}`
  const known = widths.get(key)
  if (known != null) return known
  const f = font(size, weight)
  let ctx = measurers.get(f)
  if (ctx === undefined) {
    ctx = document.createElement("canvas").getContext("2d")
    if (ctx) ctx.font = f
    measurers.set(f, ctx)
  }
  const w = ctx ? ctx.measureText(s).width : s.length * size * 0.6
  widths.set(key, w)
  return w
}

/** Shows the hover label near the pointer, kept inside the window; hides it with null text. */
export function showTip(el: HTMLElement | null, text: string | null, clientX: number, clientY: number): void {
  if (!el) return
  if (!text) { el.hidden = true; return }
  if (el.textContent !== text) el.textContent = text
  el.hidden = false
  const w = el.offsetWidth, h = el.offsetHeight
  const x = clientX + 16 + w > window.innerWidth - 8 ? clientX - 16 - w : clientX + 16
  const y = clientY + 16 + h > window.innerHeight - 8 ? clientY - 16 - h : clientY + 16
  el.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`
}
