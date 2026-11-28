import { memo } from "react"
import type { View } from "../app/urlState"
import type { DayChoice } from "../demo/weather"
import { SCALE_TICKS, tempRgb } from "../scale/tempScale"

// Along the foot of the drawing: the fixed temperature scale, the key for the view shown, and a caption that says what
// is drawn and that every number is generated.

const GRADIENT = `linear-gradient(90deg, ${Array.from({ length: 21 }, (_, i) => `rgb(${tempRgb(i * 5).join(",")}) ${i * 5}%`).join(", ")})`

function Scale() {
  return (
    <div className="scale" role="img" aria-label="Temperature scale, 0 °F violet to 100 °F red, the same on both views and every day">
      <span className="ramp" style={{ background: GRADIENT }} />
      <span className="ticks" aria-hidden="true">
        {SCALE_TICKS.map((t) => <span key={t} style={{ left: `${t}%` }}>{t === 100 ? "100°F" : `${t}°`}</span>)}
      </span>
    </div>
  )
}

function TilesKey() {
  return (
    <ul className="key" aria-label="Key">
      <li><i className="k-bar" aria-hidden="true" />bracket: longer is likelier</li>
      <li><i className="k-read" aria-hidden="true" />read so far</li>
      <li><i className="k-diamond" aria-hidden="true" />market's temperature</li>
      <li><i className="k-dash" aria-hidden="true" />forecast</li>
      <li><i className="k-now" aria-hidden="true" />now</li>
      <li><i className="k-held" aria-hidden="true" />your position, by money now</li>
      <li><i className="k-order" aria-hidden="true" />your resting order</li>
    </ul>
  )
}

function MapKey({ day }: { day: DayChoice }) {
  return (
    <ul className="key" aria-label="Key">
      <li><i className="k-money" aria-hidden="true" />your money at risk, by how it stands</li>
      <li><i className="k-ring" aria-hidden="true" />last 7 days settled</li>
      <li><i className="k-drop" aria-hidden="true" />raining now</li>
      {day === "tomorrow" ? <li><i className="k-implied" aria-hidden="true" />high the market implies</li> : <li><i className="k-city" aria-hidden="true" />city station</li>}
    </ul>
  )
}

const CAPTION: Record<View, Record<DayChoice, string>> = {
  tiles: {
    today: "Each tile is a city's high and low today, priced by a made-up market, against what its weather station has read since local midnight.",
    tomorrow: "Each tile is a city's high and low tomorrow, priced by a made-up market around the forecast.",
  },
  map: {
    today: "The temperature now across the lower 48, interpolated from about 300 stations, with your money in each city.",
    tomorrow: "Tomorrow's forecast high across the lower 48, interpolated from about 300 stations; each city's dot is the high its market implies.",
  },
}

export const Legend = memo(function Legend({ view, day, seed }: { view: View; day: DayChoice; seed: number }) {
  return (
    <footer className="legend">
      <Scale />
      {view === "tiles" ? <TilesKey /> : <MapKey day={day} />}
      <p className="caption">{CAPTION[view][day]} All data is generated (seed {seed}).</p>
    </footer>
  )
})
