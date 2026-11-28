// The page's starting state from the address, and the address for a state, so a view can be shared or captured:
// ?seed=<n>&view=tiles|map&day=today|tomorrow&city=<plain-name slug>. Anything missing or not understood takes its
// default. PURE.
import { cityById } from "../demo/cities"
import { DEFAULT_SEED } from "../demo/snapshot"
import type { DayChoice } from "../demo/weather"

export type View = "tiles" | "map"

export interface UrlState { seed: number; view: View; day: DayChoice; city: string | null }

export const DEFAULT_STATE: UrlState = { seed: DEFAULT_SEED, view: "tiles", day: "today", city: null }

const MAX_SEED = 2_147_483_647

export function readUrl(search: string): UrlState {
  const q = new URLSearchParams(search)
  const seedText = q.get("seed")
  const seed = seedText != null && /^\d{1,10}$/.test(seedText) && Number(seedText) <= MAX_SEED ? Number(seedText) : DEFAULT_STATE.seed
  const view = q.get("view") === "map" ? "map" : "tiles"
  const day = q.get("day") === "tomorrow" ? "tomorrow" : "today"
  const cityText = q.get("city")
  const city = cityText && cityById(cityText) ? cityText : null
  return { seed, view, day, city }
}

export function writeUrl(s: UrlState): string {
  const q = new URLSearchParams({ seed: String(s.seed), view: s.view, day: s.day })
  if (s.city) q.set("city", s.city)
  return `?${q.toString()}`
}
