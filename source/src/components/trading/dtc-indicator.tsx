import { useMemo } from 'react'
import { Activity, ShieldAlert, Target, TrendingDown } from 'lucide-react'
import { CandleChart, type ChartMarker } from '@/components/trading/candle-chart'
import { ema } from '@/lib/trading/indicators'
import type { Candle } from '@/lib/trading/market'
import type { Series } from '@/lib/trading/signals'

type Props = { candles: Candle[]; series: Series; digits: number; theme: string; feedStatus: string }
const RIBBON = [3, 5, 8, 10, 12, 15, 18, 21, 24, 27, 30]

export function DtcTrendScanner({ candles, series, digits, theme, feedStatus }: Props) {
  const setup = useMemo(() => {
    const closes = candles.map(c => c.close)
    const lines = RIBBON.map(period => ema(closes, period))
    const i = Math.max(0, candles.length - 2) // only use a completed candle
    const candle = candles[i]
    const prior = candles.slice(Math.max(0, i - 20), i)
    const avgRange = prior.reduce((sum, c) => sum + c.high - c.low, 0) / Math.max(1, prior.length)
    const values = lines.map(line => line[i]).filter((v): v is number => v != null)
    const bullish = values.length === RIBBON.length && values.every((v, n) => n === 0 || v <= values[n - 1]) && candle.close > values[0]
    const bearish = values.length === RIBBON.length && values.every((v, n) => n === 0 || v >= values[n - 1]) && candle.close < values[0]
    const direction = bullish ? 'BUY' : bearish ? 'SELL' : 'WAIT'
    const risk = Math.max(avgRange * 1.35, Math.abs(candle.close) * 0.0004)
    const sign = direction === 'BUY' ? 1 : direction === 'SELL' ? -1 : 0
    const entry = candle.close
    const stop = entry - sign * risk
    const targets = [1, 2, 3, 4, 5].map(multiplier => entry + sign * risk * multiplier)
    const alignment = values.slice(1).filter((v, n) => bullish ? v <= values[n] : bearish ? v >= values[n] : false).length
    const confidence = direction === 'WAIT' ? 0 : Math.round(65 + (alignment / Math.max(1, values.length - 1)) * 30)
    const volatility = Math.abs(candle.close) > 0 ? (avgRange / Math.abs(candle.close)) * 100 : 0
    const sensitivity = volatility < 0.15 ? 'Small' : volatility < 0.45 ? 'Medium' : 'Large'
    const activity = candle.high - candle.low > avgRange * 1.2 ? 'Active' : 'Inactive'
    return { direction: direction as 'BUY' | 'SELL' | 'WAIT', entry, stop, targets, confidence, candleTime: candle.time, values, volatility, sensitivity, activity }
  }, [candles])

  const markers = useMemo<ChartMarker[]>(() => {
    const closes = candles.map(c => c.close)
    const fast = ema(closes, 8), slow = ema(closes, 21)
    const found: ChartMarker[] = []
    for (let i = 2; i < candles.length - 1; i++) {
      const fastNow = fast[i], slowNow = slow[i]
      const fastPrev = fast[i - 1], slowPrev = slow[i - 1]
      const up = fastNow != null && slowNow != null && fastPrev != null && slowPrev != null && fastNow > slowNow && fastPrev <= slowPrev && candles[i].close > fastNow
      const down = fastNow != null && slowNow != null && fastPrev != null && slowPrev != null && fastNow < slowNow && fastPrev >= slowPrev && candles[i].close < fastNow
      if (up) found.push({ time: candles[i].time, direction: 'BUY' })
      if (down) found.push({ time: candles[i].time, direction: 'SELL' })
    }
    return found.slice(-12)
  }, [candles])

  const buy = setup.direction === 'BUY'
  const sell = setup.direction === 'SELL'
  const state = buy ? 'Bullish trend' : sell ? 'Bearish trend' : 'Ranging / wait'

  return <section className="space-y-3 rounded-2xl border bg-card p-3">
    <div className="flex items-center gap-2"><Activity className="size-5 text-primary"/><div><h2 className="font-display text-lg font-bold">DTC 1.3.6 · Faisal Jutt AI Trend Scanner</h2><p className="text-[11px] text-muted-foreground">Multi-EMA ribbon trend system · separate indicator module</p></div></div>
    <div className="flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground"><span className="rounded-full border px-2 py-1">EMA 3 / 5 / 8 / 10 / 12 / 15 / 18 / 21 / 24 / 27 / 30</span><span className="rounded-full border px-2 py-1">Closed-candle signals</span><span className="rounded-full border px-2 py-1">{feedStatus === 'live' ? 'LIVE feed' : 'SIMULATED feed'}</span></div>
    <div className="overflow-hidden rounded-xl border bg-background/60">
      <div className="flex items-center justify-between border-b px-3 py-2"><span className="text-xs font-semibold">Trend chart</span><span className={`rounded-md px-2 py-1 text-[10px] font-bold ${buy ? 'bg-emerald-500/15 text-emerald-500' : sell ? 'bg-rose-500/15 text-rose-500' : 'bg-muted text-muted-foreground'}`}>{setup.direction}</span></div>
      <CandleChart candles={candles} series={series} digits={digits} theme={theme} showEma200={false} customEmaPeriods={RIBBON} ribbonDirection={setup.direction} markers={markers} tradePlan={setup.direction === 'WAIT' ? undefined : { direction: setup.direction as 'BUY' | 'SELL', entry: setup.entry, stop: setup.stop, targets: setup.targets }}/>
      <div className="border-t p-2">
        <div className="mb-1 rounded bg-emerald-600 px-2 py-1 text-center text-[10px] font-bold text-white">DTC Info</div>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md bg-border text-[10px] sm:grid-cols-3">
          <InfoCell label="Position" value={buy ? 'Long' : sell ? 'Short' : 'Neutral'} positive={buy}/>
          <InfoCell label="Sensitivity" value={setup.sensitivity}/>
          <InfoCell label="State" value={state}/>
          <InfoCell label="Volatility" value={`${setup.volatility.toFixed(2)}%`}/>
          <InfoCell label="Activity" value={setup.activity}/>
          <InfoCell label="Session" value="New York"/>
        </div>
        <div className="mt-1 text-right text-[9px] text-muted-foreground">Ribbon alignment: {setup.confidence}% · NY {new Intl.DateTimeFormat('en', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date())}</div>
      </div>
    </div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <PriceTile label="Entry" value={setup.entry} digits={digits}/><PriceTile label="Stop Loss" value={setup.stop} digits={digits} danger/>
      {setup.targets.map((target, i) => <PriceTile key={i} label={`Target ${i + 1}`} value={target} digits={digits} />)}
    </div>
    <div className="flex items-start gap-2 rounded-lg bg-muted p-2.5 text-[10px] leading-relaxed text-muted-foreground"><ShieldAlert className="mt-0.5 size-4 shrink-0"/> Recreated visual style and rule-based approximation from the supplied screenshots; this is not the original proprietary DTC source code. Signals use completed candles. Confirm market conditions independently; targets are estimates, not guaranteed outcomes.</div>
  </section>
}

function InfoCell({ label, value, positive = false }: { label: string; value: string; positive?: boolean }) {
  return <div className="bg-card p-2"><span className="text-muted-foreground">{label}</span><b className={`block capitalize ${positive ? 'text-emerald-500' : ''}`}>{value}</b></div>
}

function PriceTile({ label, value, digits, danger = false }: { label: string; value: number; digits: number; danger?: boolean }) {
  return <div className={`rounded-lg border p-2 ${danger ? 'border-rose-500/30 bg-rose-500/10' : 'border-emerald-500/25 bg-emerald-500/5'}`}><div className="flex items-center gap-1 text-[10px] text-muted-foreground">{danger ? <TrendingDown className="size-3"/> : <Target className="size-3"/>}{label}</div><b className={`num mt-1 block text-xs ${danger ? 'text-rose-500' : 'text-emerald-500'}`}>{value.toFixed(digits)}</b></div>
}
