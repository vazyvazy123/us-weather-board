import { memo, useCallback, useEffect, useMemo, useRef, type MouseEvent, type PointerEvent, type RefObject } from "react"
import { CITIES } from "../demo/cities"
import { bracketWords, cityWords } from "../text/words"
import type { CityTile } from "../tiles/cityModel"
import { columnsFor, tileBoxes, tileRows, tilesHeight } from "../tiles/tileGrid"
import { hitAt, layoutTile, type TileLayout } from "../tiles/tileLayout"
import { paintTiles, roundRect } from "../tiles/tilesPaint"
import { measureText, showTip, sizedContext, useElementSize } from "./canvas"
import { notePaint } from "./paintTiming"

// The tiles as React sees them: the tiles' canvas, drawn again only when the tiles or the size change; an overlay that
// takes the pointer and rings the tile under it and the one picked; and the hover label.

const PAD = 16
const LABEL = "Every city as a tile, in rows from north to south and each row west to east. In each, the city's high and low "
  + "for the day chosen: the market's brackets as bars (longer is likelier, coloured by temperature) against what its station "
  + "has read so far (white), the temperature the market implies (gold) and the forecast (dashed), with your positions and "
  + "orders at the right and the rain at the foot. Hover for numbers; click a tile, or use the city list beside, for its day."

type Props = { tiles: readonly CityTile[]; picked: string | null; onPick: (id: string | null) => void; tip: RefObject<HTMLDivElement> }

export const TilesView = memo(function TilesView({ tiles, picked, onPick, tip }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const scene = useRef<HTMLCanvasElement>(null)
  const over = useRef<HTMLCanvasElement>(null)
  const layouts = useRef<TileLayout[]>([])
  const hover = useRef<string | null>(null)
  const size = useElementSize(box)

  const frame = useMemo(() => {
    if (!size) return null
    const w = size.w, h = tilesHeight(w - 2 * PAD, size.h, CITIES.length, PAD)
    const cols = columnsFor(w - 2 * PAD)
    return { w, h, dpr: size.dpr, boxes: tileBoxes({ x: PAD, y: PAD, w: w - 2 * PAD, h: h - 2 * PAD }, tileRows(CITIES, cols), cols) }
  }, [size])

  const paintOver = useCallback(() => {
    if (!frame) return
    const ctx = sizedContext(over.current, frame.w, frame.h, frame.dpr)
    if (!ctx) return
    ctx.clearRect(0, 0, frame.w, frame.h)
    ctx.lineWidth = 1
    for (const [id, color] of [[picked, "rgba(255,255,255,.85)"], [hover.current, "rgba(255,255,255,.45)"]] as const) {
      const b = id ? frame.boxes.find((x) => x.id === id) : undefined
      if (!b) continue
      roundRect(ctx, { x: b.x + 0.5, y: b.y + 0.5, w: b.w - 1, h: b.h - 1 }, 7)
      ctx.strokeStyle = color
      ctx.stroke()
    }
  }, [frame, picked])

  useEffect(() => {
    if (!frame) return
    const t0 = import.meta.env.DEV ? performance.now() : 0
    const byId = new Map(tiles.map((t) => [t.id, t]))
    layouts.current = frame.boxes.flatMap((b) => { const t = byId.get(b.id); return t ? [layoutTile(t, b, measureText)] : [] })
    const t1 = import.meta.env.DEV ? performance.now() : 0
    const ctx = sizedContext(scene.current, frame.w, frame.h, frame.dpr)
    if (ctx) paintTiles(ctx, frame.w, frame.h, layouts.current)
    if (import.meta.env.DEV) {
      const t2 = performance.now()
      notePaint("tiles", t2 - t0)
      notePaint("tiles.layout", t1 - t0)
      notePaint("tiles.paint", t2 - t1)
    }
  }, [frame, tiles])

  useEffect(paintOver, [paintOver, tiles])

  const at = (e: MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return hitAt(layouts.current, e.clientX - r.left, e.clientY - r.top)
  }
  const onMove = (e: PointerEvent<HTMLCanvasElement>): void => {
    const hit = at(e)
    const t = hit ? tiles.find((x) => x.id === hit.cityId) : undefined
    if ((hit?.cityId ?? null) !== hover.current) { hover.current = hit?.cityId ?? null; paintOver() }
    const ladder = t && hit?.ladder ? t[hit.ladder] : undefined
    const bracket = ladder && hit?.index != null ? ladder.brackets[hit.index] : undefined
    showTip(tip.current, t ? (ladder && bracket ? bracketWords(t, ladder, bracket) : cityWords(t)) : null, e.clientX, e.clientY)
  }
  const onLeave = (): void => {
    hover.current = null
    paintOver()
    showTip(tip.current, null, 0, 0)
  }

  return (
    <div ref={box} className="drawing scrolls">
      <div className="sheet" style={{ height: frame ? `${frame.h}px` : "100%" }}>
        <canvas ref={scene} className="scene" aria-hidden="true" />
        <canvas ref={over} className="over" role="img" aria-label={LABEL} data-testid="tiles-canvas"
          onPointerMove={onMove} onPointerLeave={onLeave} onClick={(e) => onPick(at(e)?.cityId ?? null)} />
      </div>
    </div>
  )
})
