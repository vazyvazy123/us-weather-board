import { memo, useCallback, useEffect, useMemo, useRef, type MouseEvent, type PointerEvent, type RefObject } from "react"
import type { Snapshot } from "../demo/snapshot"
import { stationLand } from "../demo/stations"
import type { DayChoice } from "../demo/weather"
import { cellsOnLand, fieldOf, isolines, valueAt, type Field, type PlaceTemp } from "../map/field"
import { isLand } from "../map/landMask"
import { mapFit, mapMarks, markAt, type MapMark } from "../map/mapModel"
import { paintMap, renderBase } from "../map/mapPaint"
import { cityWords } from "../text/words"
import type { CityTile } from "../tiles/cityModel"
import { measureText, showTip, sizedContext, useElementSize } from "./canvas"
import { notePaint } from "./paintTiming"

// The map as React sees it: the scene's canvas (the field and the marks, worked out and drawn again only when the
// readings, the tiles or the size change), an overlay that takes the pointer and rings the city under it and the one
// picked, and the hover label: a city's numbers, or the field's temperature anywhere on land.

/** the field's cell, px: one value per 4 × 4 pixels, scaled up smoothly */
const CELL = 4
const ISOLINE_STEP = 10

type Props = { snapshot: Snapshot; tiles: readonly CityTile[]; day: DayChoice; picked: string | null; onPick: (id: string | null) => void; tip: RefObject<HTMLDivElement> }

function label(day: DayChoice): string {
  const what = day === "today" ? "the temperature now, interpolated from about 300 stations" : "tomorrow's forecast high, interpolated from about 300 stations"
  return `A map of the lower 48 in an Albers equal-area projection, coloured by ${what} on one fixed scale (0 °F violet to 100 °F red), `
    + "with lines every 10°. Each city where you hold positions has a circle sized by the money at risk and filled by how it stands; "
    + "a ring shows the last 7 days' settled result; a raindrop marks rain now. Hover for numbers; click a city, or use the list beside, for its day."
}

export const MapView = memo(function MapView({ snapshot, tiles, day, picked, onPick, tip }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const scene = useRef<HTMLCanvasElement>(null)
  const over = useRef<HTMLCanvasElement>(null)
  const base = useRef<HTMLCanvasElement | null>(null)
  const marks = useRef<MapMark[]>([])
  const field = useRef<Field | null>(null)
  const hover = useRef<string | null>(null)
  const size = useElementSize(box)
  const fit = useMemo(() => (size ? mapFit(size.w, size.h) : null), [size])
  // which cells of the field can show: worked out once per size, not per set of readings
  const onLand = useMemo(() => (size && fit ? cellsOnLand(stationLand(), fit, size.w, size.h, CELL) : null), [size, fit])
  const points = useMemo((): PlaceTemp[] => snapshot.stations.map((s) => [s.lon, s.lat, day === "today" ? s.now : s.tomorrowHigh]), [snapshot, day])

  const paintOver = useCallback(() => {
    if (!size) return
    const ctx = sizedContext(over.current, size.w, size.h, size.dpr)
    if (!ctx) return
    ctx.clearRect(0, 0, size.w, size.h)
    ctx.lineWidth = 1
    for (const [id, color] of [[picked, "rgba(255,255,255,.9)"], [hover.current, "rgba(255,255,255,.55)"]] as const) {
      const m = id ? marks.current.find((x) => x.id === id) : undefined
      if (!m) continue
      ctx.beginPath()
      ctx.arc(m.x, m.y, Math.max(m.radius, 6) + 8, 0, Math.PI * 2)
      ctx.strokeStyle = color
      ctx.stroke()
    }
  }, [size, picked])

  useEffect(() => {
    if (!size || !fit || !onLand) return
    const t0 = import.meta.env.DEV ? performance.now() : 0
    const f = fieldOf(points, fit, size.w, size.h, { cell: CELL, only: onLand })
    const t1 = import.meta.env.DEV ? performance.now() : 0
    base.current ??= document.createElement("canvas")
    renderBase(base.current, size.w, size.h, size.dpr, fit, f, isolines(f, ISOLINE_STEP))
    const t2 = import.meta.env.DEV ? performance.now() : 0
    field.current = f
    marks.current = mapMarks(tiles, fit, { x: 0, y: 0, w: size.w, h: size.h }, measureText)
    const ctx = sizedContext(scene.current, size.w, size.h, size.dpr)
    if (ctx) paintMap(ctx, size.w, size.h, base.current, marks.current, day === "tomorrow")
    if (import.meta.env.DEV) {
      const t3 = performance.now()
      notePaint("map", t3 - t0)
      notePaint("map.field", t1 - t0)
      notePaint("map.base", t2 - t1)
      notePaint("map.marks", t3 - t2)
    }
  }, [size, fit, onLand, points, tiles, day])

  // after the scene (declared after it, so it runs after it): the rings move with the marks
  useEffect(paintOver, [paintOver, fit, points, tiles])

  const at = (e: MouseEvent<HTMLCanvasElement>): { x: number; y: number; mark: MapMark | null } => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - r.left, y = e.clientY - r.top
    return { x, y, mark: markAt(marks.current, x, y) }
  }
  const fieldWords = (x: number, y: number): string | null => {
    const f = field.current
    if (!f || !fit || !isLand(stationLand(), (x - fit.ox) / fit.k, (y - fit.oy) / fit.k)) return null
    const v = valueAt(f, x, y)
    if (v == null) return null
    return day === "today" ? `About ${Math.round(v)}°F here now, between stations` : `Forecast high about ${Math.round(v)}°F here tomorrow`
  }
  const onMove = (e: PointerEvent<HTMLCanvasElement>): void => {
    const { x, y, mark } = at(e)
    if ((mark?.id ?? null) !== hover.current) { hover.current = mark?.id ?? null; paintOver() }
    const t = mark ? tiles.find((c) => c.id === mark.id) : undefined
    showTip(tip.current, t ? cityWords(t) : fieldWords(x, y), e.clientX, e.clientY)
  }
  const onLeave = (): void => {
    hover.current = null
    paintOver()
    showTip(tip.current, null, 0, 0)
  }

  return (
    <div ref={box} className="drawing">
      <div className="sheet">
        <canvas ref={scene} className="scene" aria-hidden="true" />
        <canvas ref={over} className="over" role="img" aria-label={label(day)} data-testid="map-canvas"
          onPointerMove={onMove} onPointerLeave={onLeave} onClick={(e) => onPick(at(e).mark?.id ?? null)} />
      </div>
    </div>
  )
})
