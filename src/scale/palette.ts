// The drawings' colours and font. One meaning per colour: white is what a station has read, gold what the market
// implies, periwinkle the forecast, violet your own positions and orders, green and red money up and down, and every
// temperature is coloured by the fixed scale (tempScale). PURE.

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'

export const INK = "#e8ebf0"
export const SOFT = "#9aa4b5"
export const FAINT = "#6f7a8c"
export const GROUND = "#06080c"

export const READ = "#ffffff"
export const MARKET = "#ffd59e"
export const FORECAST = "#a9c6ff"
export const YOU = "#c4b5fd"
export const RAIN = "#5fd3f3"

export const UP = "#86efac"
export const DOWN = "#fda4af"
export const FLAT = "#969eac"

/** Money's colour: green up, red down, grey within half a cent of even or unknown. */
export const moneyColor = (cents: number | null): string => (cents == null || Math.abs(cents) < 0.5 ? FLAT : cents > 0 ? UP : DOWN)

/** A canvas font string at `size` px and `weight`. */
export const font = (size: number, weight = 400): string => `${weight} ${size}px ${FONT}`
