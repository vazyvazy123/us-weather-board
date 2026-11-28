// Local time in a city's time zone, read through Intl (no time zone tables of our own): its offset from UTC at an
// instant, its calendar date, the instant its day began (local midnight) and clock text. Formatters are made once per
// zone. PURE.

const partsFormat = new Map<string, Intl.DateTimeFormat>()
const clockFormat = new Map<string, Intl.DateTimeFormat>()

function formatterFor(tz: string): Intl.DateTimeFormat {
  let f = partsFormat.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    partsFormat.set(tz, f)
  }
  return f
}

export interface LocalParts { year: number; month: number; day: number; hour: number; minute: number; second: number }

/** The wall clock in `tz` at `ms`. */
export function localParts(ms: number, tz: string): LocalParts {
  const p: Record<string, number> = {}
  for (const part of formatterFor(tz).formatToParts(ms)) if (part.type !== "literal") p[part.type] = Number(part.value)
  return { year: p.year, month: p.month, day: p.day, hour: p.hour % 24, minute: p.minute, second: p.second }
}

/** The zone's offset at `ms`: local wall clock minus UTC, in minutes. */
export function offsetMinutes(ms: number, tz: string): number {
  const p = localParts(ms, tz)
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000) / 60_000)
}

/** The local calendar date at `ms`, YYYY-MM-DD. */
export function localDate(ms: number, tz: string): string {
  const p = localParts(ms, tz)
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`
}

/** The instant a local date (YYYY-MM-DD, `days` later) began in `tz`: its midnight on the wall clock. */
export function midnightOf(date: string, tz: string, days = 0): number {
  const [y, m, d] = date.split("-").map(Number)
  const wall = Date.UTC(y, m - 1, d + days)
  // the offset at the guess, then again at the corrected instant, settles a day that starts near a clock change
  let ms = wall - offsetMinutes(wall, tz) * 60_000
  ms = wall - offsetMinutes(ms, tz) * 60_000
  return ms
}

/** The instant the local day holding `ms` began. */
export const localMidnight = (ms: number, tz: string): number => midnightOf(localDate(ms, tz), tz)

/** A date `days` after a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Clock text in `tz`: "3:42 pm". */
export function clockText(ms: number, tz: string): string {
  let f = clockFormat.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" })
    clockFormat.set(tz, f)
  }
  return f.format(ms).replace(/\s?AM$/, " am").replace(/\s?PM$/, " pm")
}
