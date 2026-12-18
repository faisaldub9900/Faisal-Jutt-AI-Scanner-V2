import { useEffect, useMemo, useRef, useState } from 'react'
import { getInstrument, type Instrument } from './instruments'
import { MINUTE, simCandle, simCandles, simPriceAt, type Candle } from './market'
import { computeSeries, type Series } from './signals'
import { getState, outcomeFor, setState, type FeedSource, type Settings } from './store'

const HISTORY = 320
const LIVE_POLL_MS = 5_000

/** Latest live quote per instrument, used to settle live-feed signals and demo trades. */
const liveQuotes = new Map<string, { price: number; at: number }>()

export type FeedStatus = 'simulated' | 'connecting' | 'live' | 'error'

export interface Feed {
  candles: Candle[]
  series: Series
  source: FeedSource
  status: FeedStatus
  error: string | null
  price: number
  /** Changes every time a 1-minute candle closes */
  closedAt: number
}

export function useMarketFeed(inst: Instrument, settings: Settings): Feed {
  const [candles, setCandles] = useState<Candle[]>([])
  const [status, setStatus] = useState<FeedStatus>('simulated')
  const [error, setError] = useState<string | null>(null)
  const liveRef = useRef<Candle[] | null>(null)
  const wantLive = settings.liveEnabled

  // Simulated feed (also used as the fallback while live data is unavailable)
  useEffect(() => {
    liveRef.current = null
    setCandles(simCandles(inst, HISTORY))
    const id = window.setInterval(() => {
      if (liveRef.current) return
      const now = Date.now()
      setCandles((prev) => {
        if (!prev.length) return simCandles(inst, HISTORY, now)
        const minute = Math.floor(now / MINUTE) * MINUTE
        const last = prev[prev.length - 1]
        if (last.time === minute) return [...prev.slice(0, -1), simCandle(inst, minute, now)]
        return simCandles(inst, HISTORY, now)
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [inst])

  // Live feed through the server-side proxy
  useEffect(() => {
    if (!wantLive) {
      setStatus('simulated')
      setError(null)
      liveRef.current = null
      return
    }
    let cancelled = false
    setStatus('connecting')
    const load = async () => {
      try {
        const res = await fetch('/api/market/candles', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            symbol: inst.feedSymbol,
            endpoint: settings.apiEndpoint,
            apiKey: settings.apiKey || undefined,
          }),
        })
        const body = (await res.json().catch(() => null)) as { candles?: Candle[]; error?: string } | null
        if (!res.ok || !body?.candles) throw new Error(body?.error ?? `Live feed returned ${res.status}`)
        if (cancelled) return
        liveRef.current = body.candles
        const last = body.candles[body.candles.length - 1]
        liveQuotes.set(inst.id, { price: last.close, at: Date.now() })
        setCandles(body.candles)
        setStatus('live')
        setError(null)
      } catch (e) {
        if (cancelled) return
        liveRef.current = null
        setStatus('error')
        setError(e instanceof Error ? e.message : 'Live feed unavailable')
      }
    }
    void load()
    const id = window.setInterval(load, LIVE_POLL_MS)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [inst, wantLive, settings.apiEndpoint, settings.apiKey])

  const closedCount = candles.length ? candles[candles.length - 1].time : 0
  // Indicators only need recomputing when the candle set changes
  const series = useMemo(() => computeSeries(candles), [candles])

  return {
    candles,
    series,
    source: status === 'live' ? 'live' : 'sim',
    status,
    error,
    price: candles.length ? candles[candles.length - 1].close : inst.basePrice,
    closedAt: closedCount,
  }
}

function exitPriceFor(instrumentId: string, source: FeedSource, expiry: number, now: number): number | 'void' | null {
  if (source === 'sim') return simPriceAt(getInstrument(instrumentId), expiry)
  const q = liveQuotes.get(instrumentId)
  if (q && q.at >= expiry && q.at - expiry < 30_000) return q.price
  // Live quote for the expiry moment was not observed — the record cannot be settled fairly
  if (now - expiry > 10 * MINUTE) return 'void'
  return null
}

/** Settles expired signals and demo trades. Runs once in the app shell. */
export function useSettlement() {
  useEffect(() => {
    const tick = () => {
      const now = Date.now()
      const s = getState()
      const due = (r: { status: string; expiryTime: number }) => r.status === 'pending' && r.expiryTime <= now
      if (!s.signals.some(due) && !s.trades.some(due)) return
      setState((st) => {
        let balance = st.balance
        const signals = st.signals.map((r) => {
          if (!due(r)) return r
          const exit = exitPriceFor(r.instrumentId, r.source, r.expiryTime, now)
          if (exit === null) return r
          if (exit === 'void') return { ...r, status: 'void' as const }
          return { ...r, exitPrice: exit, status: outcomeFor(r.direction, r.entryPrice, exit) }
        })
        const trades = st.trades.map((t) => {
          if (!due(t)) return t
          const exit = exitPriceFor(t.instrumentId, t.source, t.expiryTime, now)
          if (exit === null) return t
          if (exit === 'void') {
            balance += t.amount
            return { ...t, status: 'void' as const, profit: 0 }
          }
          const status = outcomeFor(t.direction, t.entryPrice, exit)
          const profit = status === 'win' ? t.amount * t.payout : status === 'draw' ? 0 : -t.amount
          balance += status === 'loss' ? 0 : t.amount + profit
          return { ...t, exitPrice: exit, status, profit: +profit.toFixed(2) }
        })
        return { ...st, signals, trades, balance: +balance.toFixed(2) }
      })
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [])
}
