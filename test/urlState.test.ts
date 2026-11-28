import { describe, expect, it } from "vitest"
import { DEFAULT_STATE, readUrl, writeUrl } from "../src/app/urlState"

// The address sets the starting view, so a screenshot can be reproduced.

describe("the address", () => {
  it("falls back to the defaults when it says nothing", () => {
    expect(readUrl("")).toEqual(DEFAULT_STATE)
  })

  it("reads a seed, a view, a day and a city", () => {
    expect(readUrl("?seed=42&view=map&day=tomorrow&city=denver")).toEqual({ seed: 42, view: "map", day: "tomorrow", city: "denver" })
  })

  it("ignores what it does not understand", () => {
    expect(readUrl("?seed=abc&view=globe&day=yesterday&city=atlantis")).toEqual(DEFAULT_STATE)
    expect(readUrl("?seed=-3").seed).toBe(DEFAULT_STATE.seed)
    expect(readUrl("?seed=99999999999").seed).toBe(DEFAULT_STATE.seed)
  })

  it("writes a state that reads back the same", () => {
    const state = { seed: 9, view: "map", day: "tomorrow", city: "new-york" } as const
    expect(readUrl(writeUrl(state))).toEqual(state)
    expect(writeUrl({ ...state, city: null })).toBe("?seed=9&view=map&day=tomorrow")
  })
})
