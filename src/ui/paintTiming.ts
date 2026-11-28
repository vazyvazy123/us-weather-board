// Paint timings for development only: each paint's duration is kept on window.__paints for a measuring script to read.
// Every call site is guarded by import.meta.env.DEV, so the production build drops the calls and this module with them.

export interface PaintTime { name: string; ms: number; at: number }

export function notePaint(name: string, ms: number): void {
  const w = window as unknown as { __paints?: PaintTime[] }
  ;(w.__paints ??= []).push({ name, ms, at: performance.now() })
}
