import { memo, useRef, type KeyboardEvent } from "react"
import type { View } from "../app/urlState"
import type { DayChoice } from "../demo/weather"
import { snapshotText } from "../text/words"

// The bar across the top: the title, the Tiles / Map switch, the Today / Tomorrow switch and the moment shown.

interface Option<T extends string> { id: T; text: string }

/** A row of buttons of which one is chosen (a radio group): click, or the arrow keys once one has focus. */
function Segmented<T extends string>({ label, options, value, onChange, testid }: { label: string; options: readonly Option<T>[]; value: T; onChange: (v: T) => void; testid: string }) {
  const group = useRef<HTMLDivElement>(null)
  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0
    if (!step) return
    e.preventDefault()
    const at = options.findIndex((o) => o.id === value)
    const next = options[(at + step + options.length) % options.length]
    onChange(next.id)
    group.current?.querySelector<HTMLButtonElement>(`[data-id="${next.id}"]`)?.focus()
  }
  return (
    <div ref={group} className="seg" role="radiogroup" aria-label={label} onKeyDown={onKey}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" data-id={o.id} data-testid={`${testid}-${o.id}`} aria-checked={value === o.id}
          tabIndex={value === o.id ? 0 : -1} onClick={() => onChange(o.id)}>
          {o.text}
        </button>
      ))}
    </div>
  )
}

const VIEWS: readonly Option<View>[] = [{ id: "tiles", text: "Tiles" }, { id: "map", text: "Map" }]
const DAYS: readonly Option<DayChoice>[] = [{ id: "today", text: "Today" }, { id: "tomorrow", text: "Tomorrow" }]

type Props = { view: View; day: DayChoice; atMs: number; onView: (v: View) => void; onDay: (d: DayChoice) => void }

export const TopBar = memo(function TopBar({ view, day, atMs, onView, onDay }: Props) {
  return (
    <header className="top">
      <div className="brand">
        <h1>US weather board</h1>
        <p>Temperature markets on a made-up exchange</p>
      </div>
      <Segmented label="View" options={VIEWS} value={view} onChange={onView} testid="view" />
      <Segmented label="Day" options={DAYS} value={day} onChange={onDay} testid="day" />
      <p className="when" data-testid="snapshot-time">
        <span>Snapshot</span> <time dateTime={new Date(atMs).toISOString()}>{snapshotText(atMs)}</time>
      </p>
    </header>
  )
})
