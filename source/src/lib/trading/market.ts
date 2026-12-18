import type { Instrument } from './instruments'

export interface Candle {
  /** Candle open time in ms (start of the minute) */
  time: number
  open: number
  high: number
  low: number
  close: number
}

export const MINUTE = 60_000

function hashString(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Deterministic pseudo-random number in [-1, 1) for an integer lattice point. */
function lattice(seed: number, n: number) {
  let x = (seed ^ Math.imul(n | 0, 0x9e3779b1)) >>> 0
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b)
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35)
  x ^= x >>> 16
  return ((x >>> 0) / 4294967296) * 2 - 1
}

function valueNoise(seed: number, t: number) {
  const i = Math.floor(t)
  const f = t - i
  const s = f * f * (3 - 2 * f)
  return lattice(seed, i) * (1 - s) + lattice(seed, i + 1) * s
}

// Octave scales in minutes. Larger scales get larger amplitudes (≈ sqrt(scale))
// so the series behaves like a bounded random walk with realistic trends.
const OCTAVES = [0.05, 0.25, 1, 3, 8, 21, 55, 144, 377, 987]

/**
 * Deterministic simulated price for an instrument at a moment in time.
 * Because it is a pure function of time, past candles and the price at any
 * signal expiry can be recomputed at any time, even after the app was closed.
 */
export function simPriceAt(inst: Instrument, timeMs: number) {
  const seed = hashString(inst.id)
  const t = timeMs / MINUTE
  let l = 0
  for (let k = 0; k < OCTAVES.length; k++) {
    const scale = OCTAVES[k]
    const amp = inst.vol * Math.sqrt(scale) * (k < 2 ? 0.35 : 1.15)
    l += valueNoise(seed + k * 7919, t / scale) * amp
  }
  return inst.basePrice * Math.exp(l)
}

const SAMPLES = 10

export function simCandle(inst: Instrument, minuteStart: number, nowMs?: number): Candle {
  const end = nowMs !== undefined ? Math.min(nowMs, minuteStart + MINUTE) : minuteStart + MINUTE
  const open = simPriceAt(inst, minuteStart)
  const close = simPriceAt(inst, end)
  let high = Math.max(open, close)
  let low = Math.min(open, close)
  const span = end - minuteStart
  for (let i = 1; i < SAMPLES; i++) {
    const p = simPriceAt(inst, minuteStart + (span * i) / SAMPLES)
    if (p > high) high = p
    if (p < low) low = p
  }
  return { time: minuteStart, open, high, low, close }
}

export function simCandles(inst: Instrument, count: number, nowMs = Date.now()): Candle[] {
  const current = Math.floor(nowMs / MINUTE) * MINUTE
  const out: Candle[] = []
  for (let i = count - 1; i >= 1; i--) out.push(simCandle(inst, current - i * MINUTE))
  out.push(simCandle(inst, current, nowMs))
  return out
}

/** Parse common OHLC payload shapes returned by market data providers. */
export function parseCandlePayload(payload: unknown): Candle[] | null {
  const list = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object'
      ? ((payload as Record<string, unknown>).candles ??
        (payload as Record<string, unknown>).data ??
        (payload as Record<string, unknown>).values ??
        (payload as Record<string, unknown>).result)
      : null
  if (!Array.isArray(list)) return null
  const out: Candle[] = []
  for (const row of list) {
    let time: unknown, open: unknown, high: unknown, low: unknown, close: unknown
    if (Array.isArray(row)) {
      ;[time, open, high, low, close] = row
    } else if (row && typeof row === 'object') {
      const r = row as Record<string, unknown>
      time = r.time ?? r.t ?? r.timestamp ?? r.datetime ?? r.date
      open = r.open ?? r.o
      high = r.high ?? r.h
      low = r.low ?? r.l
      close = r.close ?? r.c
    }
    let ts = typeof time === 'string' && !/^\d+$/.test(time) ? Date.parse(time) : Number(time)
    if (ts > 0 && ts < 1e12) ts *= 1000
    const c = { time: ts, open: Number(open), high: Number(high), low: Number(low), close: Number(close) }
    if ([c.time, c.open, c.high, c.low, c.close].every((v) => Number.isFinite(v) && v > 0)) out.push(c)
  }
  if (out.length < 30) return null
  out.sort((a, b) => a.time - b.time)
  return out
}
