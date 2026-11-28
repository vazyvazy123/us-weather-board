import { memo, useEffect, useMemo, useRef } from "react"
import { clockText } from "../demo/localTime"
import type { DayChoice } from "../demo/weather"
import { rangeText } from "../market/brackets"
import { chartWords, paintDayChart, type DayChartInput } from "../panel/dayChart"
import { moneyColor } from "../scale/palette"
import { tempColor } from "../scale/tempScale"
import { centsText, dateText, degText, dollarsText, heldText, moneyText, orderText, rainWords, wholeDeg } from "../text/words"
import { moneyTotals, type CityTile, type TileLadder } from "../tiles/cityModel"
import { sizedContext, useElementSize } from "./canvas"

// The panel beside the drawing: the city picked, close up (its numbers, its last 30 hours with the market and the
// forecast, both ladders with their prices and your marks), or with none picked, your money and every city to pick.

const CHART_H = 200

function Money({ cents }: { cents: number }) {
  return <b style={{ color: moneyColor(cents) }}>{moneyText(cents)}</b>
}

const DayChart = memo(function DayChart({ name, input }: { name: string; input: DayChartInput }) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const size = useElementSize(wrap)
  useEffect(() => {
    if (!size) return
    const ctx = sizedContext(canvas.current, size.w, CHART_H, size.dpr)
    if (ctx) paintDayChart(ctx, size.w, CHART_H, input)
  }, [size, input])
  return (
    <div ref={wrap} className="chart">
      <canvas ref={canvas} role="img" aria-label={chartWords(name, input)} />
    </div>
  )
})

function Ladder({ ladder, title }: { ladder: TileLadder; title: string }) {
  const rows = [...ladder.brackets].reverse()
  const holds = (lo: number | null, hi: number | null, f: number | null): boolean => f != null && (lo == null || Math.round(f) >= lo) && (hi == null || Math.round(f) <= hi)
  return (
    <section className="ladder" aria-label={title}>
      <h3>{title}</h3>
      <ul>
        {rows.map((b) => (
          <li key={b.key} className={holds(b.lo, b.hi, ladder.running) ? "is-read" : undefined}>
            <span className="range">{rangeText(b)}</span>
            <span className="bar" aria-hidden="true">
              {b.p != null && <i style={{ width: `${Math.max(2, b.p)}%`, background: tempColor(b.lo == null ? (b.hi ?? 0) - 1 : b.hi == null ? b.lo + 1 : (b.lo + b.hi) / 2, 0.85) }} />}
            </span>
            <span className="quote">{b.bid != null ? b.bid : "–"} / {b.ask != null ? `${b.ask}¢` : "–"}</span>
            {(b.held.length > 0 || b.orders.length > 0) && <span className="mine">{[...b.held.map(heldText), ...b.orders.map(orderText)].join(" · ")}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

const DAY_WORD: Record<DayChoice, string> = { today: "today", tomorrow: "tomorrow" }

function CityClose({ t, atMs, onClose }: { t: CityTile; atMs: number; onClose: () => void }) {
  const today = t.high.day === "today"
  const span = t.weather[t.high.day]
  const input = useMemo((): DayChartInput => ({
    tz: t.tz, atMs, path: t.weather.path, dayStartMs: span.startMs, dayEndMs: span.endMs,
    high: today ? t.weather.high : null, low: today ? t.weather.low : null,
    forecast: { high: t.high.forecast, low: t.low.forecast }, expectedHigh: t.high.expectedPath, expectedLow: t.low.expectedPath,
  }), [t, atMs, today, span])
  const day = DAY_WORD[t.high.day]
  return (
    <section className="city" aria-label={t.name} data-testid="city-panel">
      <header>
        <h2>{t.name}</h2>
        <span className="clock">{clockText(atMs, t.tz)} local</span>
        <button type="button" className="close" aria-label={`Close ${t.name}`} data-testid="panel-close" onClick={onClose}>×</button>
      </header>
      <p className="day-line">{today ? "Today" : "Tomorrow"}, {dateText(t.high.date)}</p>
      <dl className="facts">
        <div><dt>Now</dt><dd>{degText(t.now)} at {clockText(t.nowAtMs, t.tz)}</dd></div>
        {today && <div><dt>High so far</dt><dd><b className="read">{degText(t.high.running)}</b> at {clockText(t.weather.high[0], t.tz)}</dd></div>}
        {today && <div><dt>Low so far</dt><dd><b className="read">{degText(t.low.running)}</b> at {clockText(t.weather.low[0], t.tz)}</dd></div>}
        <div><dt>Market</dt><dd>high <b className="market">{degText(t.high.expected)}</b> · low <b className="market">{degText(t.low.expected)}</b></dd></div>
        <div><dt>Forecast</dt><dd>high <b className="forecast">{wholeDeg(t.high.forecast)}</b> · low <b className="forecast">{wholeDeg(t.low.forecast)}</b></dd></div>
        <div><dt>Rain</dt><dd>{rainWords(t)}</dd></div>
        {t.positions > 0 && <div><dt>You here</dt><dd><Money cents={t.openCents} /> on {dollarsText(t.costCents)} · {t.positions} held{t.orders ? ` · ${t.orders} resting` : ""}</dd></div>}
        {t.positions === 0 && t.orders > 0 && <div><dt>You here</dt><dd>{t.orders} resting {t.orders === 1 ? "order" : "orders"}</dd></div>}
        {t.settledBets > 0 && <div><dt>Last 7 days</dt><dd><Money cents={t.settledCents} /> on {t.settledBets} settled</dd></div>}
      </dl>
      <DayChart name={t.name} input={input} />
      <p className="chart-key">
        <span><i className="k-dots" aria-hidden="true" />readings, last 30 h</span>
        {today && <span><i className="k-ring" aria-hidden="true" />today's high and low so far</span>}
        <span><i className="k-gold" aria-hidden="true" />market's temperature</span>
        <span><i className="k-dash" aria-hidden="true" />forecast</span>
      </p>
      <Ladder ladder={t.high} title={`High ${day}`} />
      <Ladder ladder={t.low} title={`Low ${day}`} />
      {(t.rain.held.length > 0 || t.rain.orders.length > 0) && (
        <section className="ladder" aria-label={`Rain ${day}`}>
          <h3>Rain {day}</h3>
          <p className="mine">{[...t.rain.held.map(heldText), ...t.rain.orders.map(orderText)].join(" · ")}</p>
        </section>
      )}
    </section>
  )
}

function Summary({ tiles, onPick }: { tiles: readonly CityTile[]; onPick: (id: string) => void }) {
  const total = moneyTotals(tiles)
  const order = [...tiles].sort((a, b) => b.costCents - a.costCents || a.name.localeCompare(b.name))
  return (
    <section className="summary" aria-label="Your money and the cities">
      <h2>Your book</h2>
      <dl className="facts">
        <div><dt>Open</dt><dd><Money cents={total.openCents} /> on {dollarsText(total.costCents)} at risk</dd></div>
        <div><dt>Held</dt><dd>{total.positions} positions · {total.orders} resting orders</dd></div>
        <div><dt>Last 7 days</dt><dd><Money cents={total.settledCents} /> on {total.settledBets} settled bets</dd></div>
      </dl>
      <h3>Cities</h3>
      <ul className="cities">
        {order.map((t) => (
          <li key={t.id}>
            <button type="button" data-testid={`city-${t.id}`} onClick={() => onPick(t.id)}>
              <span className="name">{t.name}</span>
              <span className="temp" style={{ color: tempColor(t.now) }}>{wholeDeg(t.now)}</span>
              <span className="money">{t.positions ? <Money cents={t.openCents} /> : t.orders ? `${t.orders} resting` : ""}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="hint">Hover a tile or a city for its numbers; click one, or a city here, for its day close up.</p>
    </section>
  )
}

type Props = { tiles: readonly CityTile[]; picked: string | null; atMs: number; onPick: (id: string | null) => void }

export const CityPanel = memo(function CityPanel({ tiles, picked, atMs, onPick }: Props) {
  const t = picked ? tiles.find((x) => x.id === picked) : undefined
  const panel = useRef<HTMLElement>(null)
  // a pick from the list, or the close button, takes away the button that had the keyboard: hand it on to the city
  // shown, or back to the city's line in the list
  const focusNext = useRef<string | null>(null)
  useEffect(() => {
    panel.current?.scrollTo?.({ top: 0 })
    const next = focusNext.current
    focusNext.current = null
    if (!next) return
    const el = next === "panel" ? panel.current : panel.current?.querySelector<HTMLElement>(`[data-testid="city-${next}"]`)
    el?.focus({ preventScroll: true })
  }, [picked])
  const pickFromList = (id: string): void => { focusNext.current = "panel"; onPick(id) }
  const close = (): void => { focusNext.current = picked; onPick(null) }
  return (
    <aside ref={panel} className="panel" tabIndex={-1} aria-label={t ? `${t.name} close up` : "Your book"}>
      {t ? <CityClose t={t} atMs={atMs} onClose={close} /> : <Summary tiles={tiles} onPick={pickFromList} />}
      {t && <p className="unit-note">Prices are cents of a 100¢ payout: {centsText(43)} is a 43% chance.</p>}
    </aside>
  )
})
