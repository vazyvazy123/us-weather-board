// A ladder of temperature brackets and what its prices say. Each bracket covers whole degrees (64° to 65° settles Yes
// on a reading of 64 or 65); the two ends are open tails. Prices are cents of a 100¢ payout, 1 to 99, a missing side
// being null. PURE.

export interface Quote {
  /** whole °F; a null end is an open tail */
  lo: number | null
  hi: number | null
  /** the best Yes bid and offer, ¢; null when there is none */
  bid: number | null
  ask: number | null
}

/** A bracket's price: the middle of its bid and offer; with one side only, that side (a bid) or half of it (an offer,
 *  which says no more than "below this"); null with neither. */
export function bracketPrice(bid: number | null, ask: number | null): number | null {
  if (bid != null && ask != null) return (bid + ask) / 2
  if (bid != null) return bid
  return ask != null ? ask / 2 : null
}

/** The span of temperatures (°F) a bracket covers on a continuous scale: whole degrees lo to hi are lo − 0.5 up to
 *  hi + 0.5; an open tail is drawn and counted two degrees wide. */
export function bracketSpan(q: Pick<Quote, "lo" | "hi">): [number, number] {
  const a = q.lo == null ? (q.hi as number) - 1.5 : q.lo - 0.5
  const b = q.hi == null ? (q.lo as number) + 1.5 : q.hi + 0.5
  return [a, b]
}

/** The temperature a ladder implies: its prices, scaled to sum to one, spread evenly over each bracket's span, and the
 *  point where half of it lies below (the median of the distribution the market is quoting). A bracket without a price
 *  says nothing and is left out. Null when no bracket has a price. */
export function impliedTemperature(ladder: readonly Quote[]): number | null {
  const rows = ladder
    .map((q) => ({ span: bracketSpan(q), p: bracketPrice(q.bid, q.ask) }))
    .filter((r): r is { span: [number, number]; p: number } => r.p != null && r.p > 0 && Number.isFinite(r.span[0]) && Number.isFinite(r.span[1]))
    .sort((x, y) => x.span[0] - y.span[0])
  const mass = rows.reduce((s, r) => s + r.p, 0)
  if (!rows.length || mass <= 0) return null
  let below = 0
  for (const r of rows) {
    const share = r.p / mass
    if (below + share >= 0.5) return r.span[0] + ((0.5 - below) / share) * (r.span[1] - r.span[0])
    below += share
  }
  return rows[rows.length - 1].span[1]
}

/** Whether a whole-degree reading settles a bracket Yes. */
export function bracketHolds(q: Pick<Quote, "lo" | "hi">, f: number): boolean {
  const whole = Math.round(f)
  return (q.lo == null || whole >= q.lo) && (q.hi == null || whole <= q.hi)
}

/** A bracket in words: "61° or below", "64° to 65°", "74° or above". */
export function rangeText(q: Pick<Quote, "lo" | "hi">): string {
  if (q.lo == null) return `${q.hi}° or below`
  if (q.hi == null) return `${q.lo}° or above`
  return `${q.lo}° to ${q.hi}°`
}
