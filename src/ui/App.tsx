import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { readUrl, writeUrl, type View } from "../app/urlState"
import { generate } from "../demo/snapshot"
import type { DayChoice } from "../demo/weather"
import { buildTiles } from "../tiles/cityModel"
import { CityPanel } from "./CityPanel"
import { Legend } from "./Legend"
import { MapView } from "./MapView"
import { TilesView } from "./TilesView"
import { TopBar } from "./TopBar"

// The page: the generated snapshot for the seed in the address, the bar at the top, the tiles or the map, the key along
// their foot and the panel beside them. The state lives in the address too, so any view can be shared or captured.

export function App() {
  const first = useMemo(() => readUrl(window.location.search), [])
  const [view, setView] = useState<View>(first.view)
  const [day, setDay] = useState<DayChoice>(first.day)
  const [city, setCity] = useState<string | null>(first.city)
  const tip = useRef<HTMLDivElement>(null)
  const snapshot = useMemo(() => generate(first.seed), [first.seed])
  const tiles = useMemo(() => buildTiles(snapshot, day), [snapshot, day])

  useEffect(() => {
    const next = writeUrl({ seed: first.seed, view, day, city })
    if (next !== window.location.search) window.history.replaceState(null, "", next)
  }, [first.seed, view, day, city])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => { if (e.key === "Escape") setCity(null) }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [])

  const hideTip = useCallback(() => { if (tip.current) tip.current.hidden = true }, [])
  const onView = useCallback((v: View) => { hideTip(); setView(v) }, [hideTip])

  return (
    <div className="app">
      <TopBar view={view} day={day} atMs={snapshot.atMs} onView={onView} onDay={setDay} />
      <main className="stage">
        {view === "tiles"
          ? <TilesView tiles={tiles} picked={city} onPick={setCity} tip={tip} />
          : <MapView snapshot={snapshot} tiles={tiles} day={day} picked={city} onPick={setCity} tip={tip} />}
        <Legend view={view} day={day} seed={first.seed} />
      </main>
      <CityPanel tiles={tiles} picked={city} atMs={snapshot.atMs} onPick={setCity} />
      <div ref={tip} className="tip" role="tooltip" hidden />
    </div>
  )
}
