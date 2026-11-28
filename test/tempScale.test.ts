import { describe, expect, it } from "vitest"
import { ANCHORS, labDistance, oklabToRgb, putTemp, rgbToOklab, tempColor, tempRgb } from "../src/scale/tempScale"

// The fixed temperature scale: its ends, its clamping, its CSS forms, and that it is perceptually even.

describe("the temperature scale", () => {
  it("runs from the first anchor at 0 °F to the last at 100 °F", () => {
    expect(tempRgb(0)).toEqual([...ANCHORS[0]])
    expect(tempRgb(100)).toEqual([...ANCHORS[ANCHORS.length - 1]])
  })

  it("holds the end colours beyond 0 and 100 °F, and treats a missing value as 0 °F", () => {
    expect(tempRgb(-25)).toEqual(tempRgb(0))
    expect(tempRgb(130)).toEqual(tempRgb(100))
    expect(tempRgb(Number.NaN)).toEqual(tempRgb(0))
  })

  it("is fixed: a temperature always gets the same colour, to the tenth of a degree", () => {
    expect(tempRgb(61.3)).toEqual(tempRgb(61.3))
    expect(tempRgb(61.34)).toEqual(tempRgb(61.3))
    expect(tempColor(50)).toBe(`rgb(${tempRgb(50).join(",")})`)
    expect(tempColor(50, 0.5)).toBe(`rgba(${tempRgb(50).join(",")},0.5)`)
  })

  it("goes cold to hot: blue leads at freezing, green near 60 °F, red at 95 °F", () => {
    const [r32, g32, b32] = tempRgb(32), [r60, g60, b60] = tempRgb(58), [r95, g95, b95] = tempRgb(95)
    expect(b32).toBeGreaterThan(Math.max(r32, g32))
    expect(g60).toBeGreaterThan(Math.max(r60, b60))
    expect(r95).toBeGreaterThan(Math.max(g95, b95))
  })

  it("is perceptually even: every 2 °F step is about the same distance in OKLab", () => {
    const steps: number[] = []
    for (let f = 0; f < 100; f += 2) steps.push(labDistance(rgbToOklab(tempRgb(f)), rgbToOklab(tempRgb(f + 2))))
    expect(Math.max(...steps) / Math.min(...steps)).toBeLessThan(1.35)
  })

  it("converts to OKLab and back without losing the anchors", () => {
    for (const a of ANCHORS) expect(oklabToRgb(rgbToOklab(a))).toEqual([...a])
  })

  it("writes a temperature into image pixels, opaque, at the byte given", () => {
    const px = new Uint8ClampedArray(8)
    putTemp(px, 4, 72)
    expect([...px.slice(0, 4)]).toEqual([0, 0, 0, 0])
    expect([...px.slice(4)]).toEqual([...tempRgb(72), 255])
  })
})
