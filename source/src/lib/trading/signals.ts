import type { Candle } from './market'
import { ema, macd, rsi } from './indicators'

export type Direction = 'BUY' | 'SELL' | 'WAIT'

export interface Check {
  key: string
  label: string
  detail: string
  /** +1 bullish, -1 bearish, 0 neutral */
  bias: -1 | 0 | 1
  weight: number
}

export interface Analysis {
  direction: Direction
  /** Agreement of weighted factors with the chosen direction, 0–100 */
  confidence: number
  checks: Check[]
  strongCandle: { ok: boolean; dir: -1 | 0 | 1; bodyRatio: number }
  threeCandle: { ok: boolean; dir: -1 | 0 | 1 }
  patterns: { bullishEngulfing: boolean; bearishEngulfing: boolean; morningStar: boolean; eveningStar: boolean; direction: -1 | 0 | 1; names: string[] }
  values: { ema9: number; ema21: number; ema200: number; rsi: number; macd: number; signal: number; hist: number }
  /** Time of the last closed candle the analysis is based on */
  basedOn: number
  price: number
  reason: string
}

export interface Series {
  ema9: (number | null)[]
  ema21: (number | null)[]
  ema200: (number | null)[]
  rsi: (number | null)[]
  macd: (number | null)[]
  signal: (number | null)[]
  hist: (number | null)[]
}

export function computeSeries(candles: Candle[]): Series {
  const closes = candles.map((c) => c.close)
  const m = macd(closes)
  return {
    ema9: ema(closes, 9),
    ema21: ema(closes, 21),
    ema200: ema(closes, 200),
    rsi: rsi(closes, 14),
    macd: m.macd,
    signal: m.signal,
    hist: m.hist,
  }
}

const sign = (n: number): -1 | 0 | 1 => (n > 0 ? 1 : n < 0 ? -1 : 0)

/**
 * Analyse 1-minute candles for a 5-minute expiry. Only closed candles are used
 * (the forming candle is excluded) so a signal does not repaint.
 */
export function analyze(allCandles: Candle[], series?: Series): Analysis | null {
  const candles = allCandles.slice(0, -1)
  if (candles.length < 210) return null
  const s = series ?? computeSeries(allCandles)
  const i = candles.length - 1
  const last = candles[i]
  const v = {
    ema9: s.ema9[i]!,
    ema21: s.ema21[i]!,
    ema200: s.ema200[i]!,
    rsi: s.rsi[i]!,
    macd: s.macd[i]!,
    signal: s.signal[i]!,
    hist: s.hist[i]!,
  }
  const prevHist = s.hist[i - 1] ?? 0

  // Strong candle: large body relative to its range and to recent bodies
  const body = Math.abs(last.close - last.open)
  const range = Math.max(last.high - last.low, 1e-12)
  const avgBody = candles.slice(i - 14, i).reduce((a, c) => a + Math.abs(c.close - c.open), 0) / 14
  const bodyRatio = body / range
  const strongOk = bodyRatio >= 0.6 && body >= avgBody * 1.2
  const strongCandle = { ok: strongOk, dir: strongOk ? sign(last.close - last.open) : 0, bodyRatio } as Analysis['strongCandle']

  // Three-candle confirmation: three consecutive candles in the same direction with progressive closes
  const last3 = candles.slice(i - 2, i + 1)
  const dirs = last3.map((c) => sign(c.close - c.open))
  const allUp = dirs.every((d) => d === 1) && last3[2].close > last3[1].close && last3[1].close > last3[0].close
  const allDown = dirs.every((d) => d === -1) && last3[2].close < last3[1].close && last3[1].close < last3[0].close
  const threeCandle = { ok: allUp || allDown, dir: allUp ? 1 : allDown ? -1 : 0 } as Analysis['threeCandle']

  // Detect reversal patterns using closed candles only.
  const prev = candles[i - 1]
  const twoBack = candles[i - 2]
  const prevBody = Math.abs(prev.close - prev.open)
  const lastBody = Math.abs(last.close - last.open)
  const bullishEngulfing = prev.close < prev.open && last.close > last.open && last.open <= prev.close && last.close >= prev.open && lastBody >= prevBody * 0.9
  const bearishEngulfing = prev.close > prev.open && last.close < last.open && last.open >= prev.close && last.close <= prev.open && lastBody >= prevBody * 0.9
  const firstBody = Math.abs(twoBack.close - twoBack.open)
  const firstMid = (twoBack.open + twoBack.close) / 2
  const avgRecentRange = candles.slice(i - 12, i).reduce((sum, c) => sum + (c.high - c.low), 0) / 12
  const smallMiddle = prevBody <= Math.max(firstBody * 0.45, avgRecentRange * 0.18)
  const morningStar = twoBack.close < twoBack.open && firstBody >= avgRecentRange * 0.45 && smallMiddle && last.close > last.open && last.close >= firstMid
  const eveningStar = twoBack.close > twoBack.open && firstBody >= avgRecentRange * 0.45 && smallMiddle && last.close < last.open && last.close <= firstMid
  const patternNames = [ ...(bullishEngulfing ? ['Bullish Engulfing'] : []), ...(bearishEngulfing ? ['Bearish Engulfing'] : []), ...(morningStar ? ['Morning Star'] : []), ...(eveningStar ? ['Evening Star'] : []) ]
  const patternDir: -1 | 0 | 1 = bullishEngulfing || morningStar ? 1 : bearishEngulfing || eveningStar ? -1 : 0
  const patterns: Analysis['patterns'] = { bullishEngulfing, bearishEngulfing, morningStar, eveningStar, direction: patternDir, names: patternNames }

  const rsiBias: -1 | 0 | 1 = v.rsi >= 52 && v.rsi <= 70 ? 1 : v.rsi <= 48 && v.rsi >= 30 ? -1 : 0
  const rsiDetail =
    v.rsi > 70 ? 'Overbought — avoid chasing buys' : v.rsi < 30 ? 'Oversold — avoid chasing sells' : rsiBias === 1 ? 'Bullish momentum zone' : rsiBias === -1 ? 'Bearish momentum zone' : 'Neutral zone'

  const checks: Check[] = [
    {
      key: 'ema-cross',
      label: 'EMA 9 / EMA 21',
      detail: v.ema9 > v.ema21 ? 'EMA 9 above EMA 21' : 'EMA 9 below EMA 21',
      bias: sign(v.ema9 - v.ema21),
      weight: 2,
    },
    {
      key: 'ema-trend',
      label: 'EMA 200 trend',
      detail: last.close > v.ema200 ? 'Price above EMA 200 (uptrend)' : 'Price below EMA 200 (downtrend)',
      bias: sign(last.close - v.ema200),
      weight: 2,
    },
    { key: 'rsi', label: 'RSI 14', detail: `${v.rsi.toFixed(1)} · ${rsiDetail}`, bias: rsiBias, weight: 1.5 },
    {
      key: 'macd',
      label: 'MACD (12, 26, 9)',
      detail: `${v.hist >= 0 ? 'Histogram positive' : 'Histogram negative'}${Math.abs(v.hist) > Math.abs(prevHist) ? ', expanding' : ', fading'}`,
      bias: sign(v.hist),
      weight: 1.5,
    },
    {
      key: 'strong',
      label: 'Strong candle',
      detail: strongOk ? `Body ${(bodyRatio * 100).toFixed(0)}% of range, above average` : `Body ${(bodyRatio * 100).toFixed(0)}% of range — not strong`,
      bias: strongCandle.dir,
      weight: 1.5,
    },
    {
      key: 'three',
      label: 'Three-candle confirmation',
      detail: threeCandle.ok ? `Three consecutive ${threeCandle.dir === 1 ? 'bullish' : 'bearish'} candles` : 'No three-candle sequence',
      bias: threeCandle.dir,
      weight: 1.5,
    },
    { key: 'bullish-engulfing', label: 'Bullish Engulfing', detail: bullishEngulfing ? 'Bullish reversal pattern confirmed' : 'Not detected', bias: bullishEngulfing ? 1 : 0, weight: 1.25 },
    { key: 'bearish-engulfing', label: 'Bearish Engulfing', detail: bearishEngulfing ? 'Bearish reversal pattern confirmed' : 'Not detected', bias: bearishEngulfing ? -1 : 0, weight: 1.25 },
    { key: 'morning-star', label: 'Morning Star', detail: morningStar ? 'Bullish three-candle reversal confirmed' : 'Not detected', bias: morningStar ? 1 : 0, weight: 1.25 },
    { key: 'evening-star', label: 'Evening Star', detail: eveningStar ? 'Bearish three-candle reversal confirmed' : 'Not detected', bias: eveningStar ? -1 : 0, weight: 1.25 },
  ]

  const total = checks.reduce((a, c) => a + c.weight, 0)
  const score = checks.reduce((a, c) => a + c.bias * c.weight, 0)
  const dir = sign(score)
  const agree = checks.filter((c) => c.bias === dir).reduce((a, c) => a + c.weight, 0)
  const confidence = dir === 0 ? 0 : Math.round((agree / total) * 100)

  const trendAligned = dir !== 0 && sign(v.ema9 - v.ema21) === dir && sign(last.close - v.ema200) === dir
  const candleConfirmed = (strongCandle.ok && strongCandle.dir === dir) || (threeCandle.ok && threeCandle.dir === dir) || patternDir === dir
  const notExtreme = dir === 1 ? v.rsi < 75 : v.rsi > 25
  const macdOk = sign(v.hist) === dir

  let direction: Direction = 'WAIT'
  let reason = ''
  if (!trendAligned) reason = 'EMA trend is not aligned — wait for a clean trend.'
  else if (!macdOk) reason = 'MACD momentum does not confirm the trend.'
  else if (!candleConfirmed) reason = 'Waiting for a strong candle, three-candle confirmation, or reversal pattern.'
  else if (!notExtreme) reason = 'RSI is at an extreme — entry risk is elevated.'
  else if (confidence < 65) reason = 'Confluence is too weak for an entry.'
  else {
    direction = dir === 1 ? 'BUY' : 'SELL'
    reason = `${direction === 'BUY' ? 'Bullish' : 'Bearish'} trend, momentum and candle confirmation are aligned for a 5-minute expiry.`
  }

  return { direction, confidence, checks, strongCandle, threeCandle, patterns, values: v, basedOn: last.time, price: last.close, reason }
}
