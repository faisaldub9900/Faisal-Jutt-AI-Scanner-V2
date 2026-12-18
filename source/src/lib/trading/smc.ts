import type { Candle } from './market'

export type SmcZoneKind = 'Bullish Order Block' | 'Bearish Order Block' | 'Resistance' | 'Support' | 'Liquidity High' | 'Liquidity Low'
export type SmcZone = { kind: SmcZoneKind; low: number; high: number; note: string }

/** Rule-based zones from confirmed historical candles; estimates, not actual institutional orders. */
export function smartMoneyZones(candles: Candle[]): SmcZone[] {
  const recent = candles.slice(-100)
  if (recent.length < 10) return []
  const zones: SmcZone[] = []
  const avgRange = recent.reduce((s, c) => s + c.high - c.low, 0) / recent.length
  for (let i = 3; i < recent.length - 2; i++) {
    const c = recent[i], next = recent[i + 1], next2 = recent[i + 2]
    const impulseUp = next.close > next.open && next2.close > next2.open && next2.close - c.low > avgRange * 1.8
    const impulseDown = next.close < next.open && next2.close < next2.open && c.high - next2.close > avgRange * 1.8
    if (impulseUp && c.close < c.open) zones.push({ kind: 'Bullish Order Block', low: c.low, high: c.high, note: 'Last bearish candle before upward displacement' })
    if (impulseDown && c.close > c.open) zones.push({ kind: 'Bearish Order Block', low: c.low, high: c.high, note: 'Last bullish candle before downward displacement' })
  }
  const pivots: { high: number; low: number }[] = []
  for (let i = 2; i < recent.length - 2; i++) {
    const c = recent[i], around = [recent[i - 2], recent[i - 1], recent[i + 1], recent[i + 2]]
    if (around.every(x => c.high > x.high) || around.every(x => c.low < x.low)) pivots.push({ high: c.high, low: c.low })
  }
  const last = recent[recent.length - 1]
  const resistance = pivots.filter(p => p.high > last.close).sort((a,b) => a.high-b.high)[0]
  const support = pivots.filter(p => p.low < last.close).sort((a,b) => b.low-a.low)[0]
  if (resistance) zones.push({ kind: 'Resistance', low: resistance.high-avgRange*.12, high: resistance.high+avgRange*.12, note: 'Recent confirmed swing-high area' })
  if (support) zones.push({ kind: 'Support', low: support.low-avgRange*.12, high: support.low+avgRange*.12, note: 'Recent confirmed swing-low area' })
  const highs = recent.slice(-30).map(c=>c.high), lows = recent.slice(-30).map(c=>c.low)
  const max = Math.max(...highs), min = Math.min(...lows)
  zones.push({ kind: 'Liquidity High', low: max-avgRange*.08, high: max+avgRange*.08, note: 'Potential buy-side liquidity above recent highs' })
  zones.push({ kind: 'Liquidity Low', low: min-avgRange*.08, high: min+avgRange*.08, note: 'Potential sell-side liquidity below recent lows' })
  return zones.slice(-8).reverse()
}

export function aggregateCandles(candles: Candle[], timeframe: string): Candle[] {
  const minutes = ({ '1m': 1, '3m': 3, '5m': 5, '15m': 15, '30m': 30, '1h': 60, '4h': 240 } as Record<string, number>)[timeframe] ?? 1
  if (minutes === 1) return candles
  const span = minutes * 60_000
  const out: Candle[] = []
  for (const c of candles) {
    const bucket = Math.floor(c.time / span) * span
    const last = out[out.length - 1]
    if (!last || last.time !== bucket) out.push({ time: bucket, open: c.open, high: c.high, low: c.low, close: c.close })
    else { last.high = Math.max(last.high, c.high); last.low = Math.min(last.low, c.low); last.close = c.close }
  }
  return out
}

export type PatternSetup = {
  pattern: 'Order Block Rejection' | 'Liquidity Sweep / Breakout Trap'
  direction: 'BUY' | 'SELL' | 'WAIT'
  entry: number | null
  stop: number | null
  tp1: number | null
  tp2: number | null
  confidence: number
  candleTime: number | null
  reason: string
}

/** Confirmed-candle pattern checks. These are rule-based candidates, not predictions. */
export function detectPatternSetups(candles: Candle[], zones: SmcZone[]): PatternSetup[] {
  const wait = (pattern: PatternSetup['pattern'], reason: string): PatternSetup => ({ pattern, direction: 'WAIT', entry: null, stop: null, tp1: null, tp2: null, confidence: 0, candleTime: null, reason })
  if (candles.length < 25) return [wait('Order Block Rejection', 'Need at least 25 candles to check a confirmed retest.'), wait('Liquidity Sweep / Breakout Trap', 'Need at least 25 candles to check a confirmed liquidity sweep.')]
  const i = candles.length - 2 // last fully closed candle; ignore the still-forming candle
  const c = candles[i]
  const prior = candles.slice(Math.max(0, i - 12), i)
  const avg = prior.reduce((s, v) => s + (v.high - v.low), 0) / Math.max(1, prior.length)
  const make = (pattern: PatternSetup['pattern'], direction: 'BUY' | 'SELL', entry: number, stop: number, reason: string, confidence: number): PatternSetup => {
    const risk = Math.max(Math.abs(entry - stop), avg * 0.15)
    const sign = direction === 'BUY' ? 1 : -1
    return { pattern, direction, entry, stop, tp1: entry + sign * risk, tp2: entry + sign * risk * 2, confidence, candleTime: c.time, reason }
  }

  // Liquidity grab: wick pierces a recent swing extreme, then the closed candle returns inside.
  const priorHigh = Math.max(...prior.map(v => v.high))
  const priorLow = Math.min(...prior.map(v => v.low))
  const upperWick = c.high - Math.max(c.open, c.close)
  const lowerWick = Math.min(c.open, c.close) - c.low
  const sweepSell = c.high > priorHigh && c.close < priorHigh && upperWick > avg * 0.2 && c.close < c.open
  const sweepBuy = c.low < priorLow && c.close > priorLow && lowerWick > avg * 0.2 && c.close > c.open
  const liquidity = sweepSell
    ? make('Liquidity Sweep / Breakout Trap', 'SELL', c.close, c.high + avg * 0.12, 'Closed candle swept recent highs and closed back below them: possible buy-side liquidity grab.', 75)
    : sweepBuy
      ? make('Liquidity Sweep / Breakout Trap', 'BUY', c.close, c.low - avg * 0.12, 'Closed candle swept recent lows and closed back above them: possible sell-side liquidity grab.', 75)
      : wait('Liquidity Sweep / Breakout Trap', 'No confirmed sweep-and-reclaim on the latest closed candle.')

  // Order-block retest: confirmed candle trades into a recent zone and closes away from it.
  const recentZones = zones.filter(z => z.kind === 'Bullish Order Block' || z.kind === 'Bearish Order Block')
  let order: PatternSetup = wait('Order Block Rejection', 'No confirmed order-block rejection on the latest closed candle.')
  for (const z of recentZones) {
    const touched = c.low <= z.high && c.high >= z.low
    if (!touched) continue
    if (z.kind === 'Bullish Order Block' && c.close > z.high && c.close > c.open) {
      order = make('Order Block Rejection', 'BUY', c.close, Math.min(c.low, z.low) - avg * 0.08, 'Price retested a bullish order-block zone and the closed candle rejected upward.', 70)
      break
    }
    if (z.kind === 'Bearish Order Block' && c.close < z.low && c.close < c.open) {
      order = make('Order Block Rejection', 'SELL', c.close, Math.max(c.high, z.high) + avg * 0.08, 'Price retested a bearish order-block zone and the closed candle rejected downward.', 70)
      break
    }
  }
  return [order, liquidity]
}
