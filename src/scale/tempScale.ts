// One temperature scale for every view and every day: 0 °F deep violet through blue, cyan, green and gold to 100 °F red,
// so a colour always means the same temperature and a region's pattern can be recognised from one day to the next.
// Below 0 °F and above 100 °F take the end colours.
//
// The scale is perceptual: its anchor colours are joined by straight lines in OKLab (a colour space where equal distances
// look like equal differences), and temperature is laid along that path by arc length, so every degree anywhere on the
// scale is the same visible step. It is baked once into a table of 1001 entries, one per tenth of a degree. PURE.

export const SCALE_MIN_F = 0
export const SCALE_MAX_F = 100
export const SCALE_TICKS: readonly number[] = [0, 20, 40, 60, 80, 100]

/** The scale's colours in order, cold to hot, as sRGB bytes. */
export const ANCHORS: ReadonlyArray<readonly [number, number, number]> = [
  [44, 22, 92], [76, 42, 160], [62, 92, 222], [40, 150, 236], [34, 196, 214], [44, 200, 150],
  [116, 208, 92], [214, 208, 74], [246, 176, 68], [240, 120, 60], [222, 72, 62], [184, 36, 74],
]

export type Lab = readonly [number, number, number]

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toGamma = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)

/** sRGB bytes to OKLab (L in 0..1). */
export function rgbToOklab([r8, g8, b8]: readonly [number, number, number]): Lab {
  const r = toLinear(r8 / 255), g = toLinear(g8 / 255), b = toLinear(b8 / 255)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

/** OKLab to sRGB bytes, clipped to the gamut. */
export function oklabToRgb([L, A, B]: Lab): [number, number, number] {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
  return lin.map((c) => Math.round(255 * Math.min(1, Math.max(0, toGamma(Math.min(1, Math.max(0, c))))))) as [number, number, number]
}

export const labDistance = (p: Lab, q: Lab): number => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])

/** The table: the anchors' path in OKLab sampled at 1001 points equally spaced along its length, three bytes each. */
const LUT = (() => {
  const labs = ANCHORS.map(rgbToOklab)
  const cum = [0]
  for (let i = 1; i < labs.length; i++) cum.push(cum[i - 1] + labDistance(labs[i - 1], labs[i]))
  const total = cum[cum.length - 1]
  const lut = new Uint8ClampedArray(1001 * 3)
  let seg = 1
  for (let i = 0; i <= 1000; i++) {
    const along = (i / 1000) * total
    while (seg < labs.length - 1 && cum[seg] < along) seg++
    const t = (along - cum[seg - 1]) / (cum[seg] - cum[seg - 1])
    const a = labs[seg - 1], b = labs[seg]
    const rgb = oklabToRgb([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])
    lut.set(rgb, i * 3)
  }
  return lut
})()

const slot = (f: number): number => (Number.isFinite(f) ? Math.round(Math.min(SCALE_MAX_F, Math.max(SCALE_MIN_F, f)) * 10) * 3 : 0)

/** A temperature's colour as red, green and blue bytes. */
export function tempRgb(f: number): [number, number, number] {
  const i = slot(f)
  return [LUT[i], LUT[i + 1], LUT[i + 2]]
}

/** A temperature's colour as a CSS colour, with `alpha`. */
export function tempColor(f: number, alpha = 1): string {
  const i = slot(f)
  return alpha >= 1 ? `rgb(${LUT[i]},${LUT[i + 1]},${LUT[i + 2]})` : `rgba(${LUT[i]},${LUT[i + 1]},${LUT[i + 2]},${Math.round(alpha * 1000) / 1000})`
}

/** Writes a temperature's colour into an image's pixels at byte `at`, opaque. */
export function putTemp(data: Uint8ClampedArray, at: number, f: number): void {
  const i = slot(f)
  data[at] = LUT[i]
  data[at + 1] = LUT[i + 1]
  data[at + 2] = LUT[i + 2]
  data[at + 3] = 255
}
