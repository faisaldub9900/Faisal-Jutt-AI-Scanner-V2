import { useEffect, useMemo, useRef } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Activity, AlertTriangle, BellPlus, ChevronRight, Radio, Wifi, WifiOff } from 'lucide-react'
import { toast } from 'sonner'
import { CandleChart, type ChartMarker } from '@/components/trading/candle-chart'
import { Chips, InstrumentPicker, MarketBadge } from '@/components/trading/instrument-picker'
import { SignalCard } from '@/components/trading/signal-card'
import { DemoTradePanel } from '@/components/trading/demo-trade'
import { StatusPill } from '@/components/trading/status-pill'
import { fmtCountdown, fmtTime, useNow } from '@/components/trading/use-now'
import { Button } from '@/components/ui/button'
import { useMarketFeed } from '@/lib/trading/feed'
import { formatPrice, getInstrument, isMarketOpen, PLATFORMS, type Platform } from '@/lib/trading/instruments'
import { MINUTE } from '@/lib/trading/market'
import { analyze } from '@/lib/trading/signals'
import { addSignal, EXPIRY_MS, updateSettings, useAppState, useSettings } from '@/lib/trading/store'
import { cn } from '@/lib/utils'
import { aggregateCandles, smartMoneyZones } from '@/lib/trading/smc'
import { computeSeries } from '@/lib/trading/signals'

export const Route = createFileRoute('/')({
  component: SignalsScreen,
})

function SignalsScreen() {
  const settings = useSettings()
  const inst = getInstrument(settings.instrumentId)
  const feed = useMarketFeed(inst, settings)
  const now = useNow()
  const allSignals = useAppState((s) => s.signals)
  const marketOpen = now === 0 ? true : isMarketOpen(inst, new Date(now))

  const analysis = useMemo(() => analyze(feed.candles, feed.series), [feed.candles, feed.series])
  const chartCandles = useMemo(() => aggregateCandles(feed.candles, settings.chartTimeframe), [feed.candles, settings.chartTimeframe])
  const chartSeries = useMemo(() => computeSeries(chartCandles), [chartCandles])
  const chartZones = useMemo(() => settings.showSmcOnChart ? smartMoneyZones(chartCandles) : [], [chartCandles, settings.showSmcOnChart])

  const instSignals = useMemo(() => allSignals.filter((r) => r.instrumentId === inst.id), [allSignals, inst.id])
  const markers = useMemo<ChartMarker[]>(
    () => instSignals.map((r) => ({ time: Math.floor(r.entryTime / MINUTE) * MINUTE - MINUTE, direction: r.direction })),
    [instSignals],
  )

  // Auto-record a signal as soon as a 1-minute candle closes with a confirmed setup
  const lastRecorded = useRef(0)
  useEffect(() => {
    if (!analysis || analysis.direction === 'WAIT' || !settings.autoRecord || !marketOpen) return
    if (analysis.confidence < settings.minConfidence) return
    const entryTime = analysis.basedOn + MINUTE
    if (Date.now() - entryTime > 20_000 || lastRecorded.current === entryTime) return
    lastRecorded.current = entryTime
    const added = addSignal({
      instrumentId: inst.id,
      symbol: inst.symbol,
      platform: settings.platform,
      direction: analysis.direction,
      confidence: analysis.confidence,
      entryTime,
      entryPrice: analysis.price,
      expiryTime: entryTime + EXPIRY_MS,
      source: feed.source,
      auto: true,
    })
    if (added) {
      toast(`${analysis.direction} signal · ${inst.symbol}`, {
        description: `${analysis.confidence}% confluence · 5-minute expiry. Tracked in History.`,
      })
      if (settings.whatsappEnabled && settings.whatsappPhone) {
        void fetch('/api/alerts/whatsapp', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            to: settings.whatsappPhone,
            direction: analysis.direction,
            symbol: inst.symbol,
            confidence: analysis.confidence,
            entryPrice: analysis.price.toString(),
            timeframe: 'M1 chart / 5m expiry',
            test: false,
          }),
        }).then(async (res) => {
          if (!res.ok) {
            const body = await res.json().catch(() => null) as { error?: string } | null
            toast.error('WhatsApp alert not sent', { description: body?.error ?? 'Check WhatsApp API settings.' })
          }
        }).catch(() => toast.error('WhatsApp alert network error'))
      }
    }
  }, [analysis, settings.autoRecord, settings.minConfidence, settings.platform, settings.whatsappEnabled, settings.whatsappPhone, marketOpen, inst, feed.source])

  const trackManually = () => {
    if (!analysis || analysis.direction === 'WAIT') return
    const t = Date.now()
    const added = addSignal({
      instrumentId: inst.id,
      symbol: inst.symbol,
      platform: settings.platform,
      direction: analysis.direction,
      confidence: analysis.confidence,
      entryTime: t,
      entryPrice: feed.price,
      expiryTime: t + EXPIRY_MS,
      source: feed.source,
      auto: false,
    })
    if (added) toast.success('Signal added to history', { description: `Result is checked at ${fmtTime(t + EXPIRY_MS)}.` })
  }

  const first = feed.candles.length > 60 ? feed.candles[feed.candles.length - 61].close : feed.price
  const change = ((feed.price - first) / first) * 100
  const nextCandleIn = now ? MINUTE - (now % MINUTE) : MINUTE
  const canTrack = analysis && analysis.direction !== 'WAIT' && marketOpen && analysis.confidence >= settings.minConfidence

  const selectPlatform = (p: Platform) => {
    const ok = inst.platforms.includes(p)
    updateSettings({ platform: p, ...(ok ? {} : { instrumentId: 'eur-usd-otc' }) })
  }

  return (
    <div className="space-y-4 lg:grid lg:grid-cols-[1fr_22rem] lg:gap-4 lg:space-y-0">
      <h1 className="sr-only">Faisal Jutt Jenixa AI Trading — live signal analysis</h1>
      <div className="space-y-4">
        <Chips options={PLATFORMS} value={settings.platform} onChange={selectPlatform} />

        <section className="rounded-2xl border bg-card p-3 sm:p-4" aria-label="Chart">
          <div className="flex items-start justify-between gap-2 px-1">
            <div className="min-w-0">
              <InstrumentPicker
                current={inst}
                platform={settings.platform}
                onSelect={(i) => updateSettings({ instrumentId: i.id })}
              />
              <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                <MarketBadge inst={inst} />
                <span className="truncate">{inst.name}</span>
              </div>
            </div>
            <div className="text-right">
              <div className="num text-xl font-semibold">{formatPrice(inst, feed.price)}</div>
              <div className={cn('num text-xs font-medium', change >= 0 ? 'text-bull' : 'text-bear')}>
                {change >= 0 ? '+' : ''}
                {change.toFixed(3)}% · 1h
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2 px-1 text-[11px]">
            <label className="flex items-center gap-1 text-muted-foreground">Chart TF <select aria-label="Chart timeframe" className="rounded-md border bg-card px-2 py-1 text-foreground" value={settings.chartTimeframe} onChange={e => updateSettings({ chartTimeframe: e.target.value })}>{['1m','3m','5m','15m','30m','1h','4h'].map(tf => <option key={tf} value={tf}>{tf}</option>)}</select></label>
            <span className="text-muted-foreground">Signal engine: M1 · 5-minute expiry</span>
            <FeedBadge status={feed.status} />
          </div>

          <div className="mt-2">
            <CandleChart
              candles={chartCandles}
              series={chartSeries}
              digits={inst.digits}
              theme={settings.theme}
              showEma200={settings.showEma200}
              customEmaPeriods={settings.emaPeriods}
              emaColors={settings.emaColors}
              smcZones={chartZones}
              markers={markers}
            />
          </div>
          {feed.status === 'error' && (
            <p className="mt-2 flex items-start gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
              <WifiOff className="mt-0.5 size-3.5 shrink-0" />
              <span>
                Live data unavailable ({feed.error}). Showing the simulated feed.{' '}
                <Link to="/settings" className="font-semibold text-primary">Check API settings</Link>
              </span>
            </p>
          )}
        </section>
      </div>

      <div className="space-y-4">
        <SignalCard analysis={analysis} nextCandleIn={nextCandleIn} marketOpen={marketOpen} minConfidence={settings.minConfidence} />

        <Button onClick={trackManually} disabled={!canTrack} variant="outline" className="h-11 w-full rounded-xl">
          <BellPlus /> Track this signal now
        </Button>

        <DemoTradePanel inst={inst} price={feed.price} source={feed.source} disabled={!marketOpen || feed.candles.length === 0} now={now} />

        <section className="rounded-2xl border bg-card" aria-labelledby="recent-heading">
          <div className="flex items-center justify-between px-4 pt-4 pb-2">
            <h2 id="recent-heading" className="flex items-center gap-1.5 font-display text-base font-bold">
              <Activity className="size-4 text-primary" /> Recent {inst.symbol} signals
            </h2>
            <Link to="/history" className="flex items-center text-xs font-semibold text-primary">
              All <ChevronRight className="size-3.5" />
            </Link>
          </div>
          {instSignals.length === 0 ? (
            <p className="px-4 pb-4 text-sm text-muted-foreground">
              No signals yet. Confirmed setups are recorded automatically when a candle closes.
            </p>
          ) : (
            <ul className="divide-y">
              {instSignals.slice(0, 5).map((r) => (
                <li key={r.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className={cn('w-10 font-bold', r.direction === 'BUY' ? 'text-bull' : 'text-bear')}>{r.direction}</span>
                  <span className="num text-xs text-muted-foreground">{fmtTime(r.entryTime)}</span>
                  <span className="num text-xs">{formatPrice(inst, r.entryPrice)}</span>
                  <span className="ml-auto">
                    <StatusPill status={r.status} countdown={fmtCountdown(r.expiryTime - now)} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="flex gap-2 rounded-xl border border-dashed px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
          <AlertTriangle className="size-4 shrink-0 text-primary" />
          Signals are technical analysis, not financial advice, and profits are never guaranteed. Binary and OTC trading carries a high risk of losing money — practise in demo mode first.
        </p>
      </div>
    </div>
  )
}

function FeedBadge({ status }: { status: string }) {
  if (status === 'live')
    return (
      <span className="ml-auto flex items-center gap-1 font-semibold text-bull">
        <Radio className="size-3 animate-pulse motion-reduce:animate-none" /> Live · OTCcharts
      </span>
    )
  if (status === 'connecting')
    return (
      <span className="ml-auto flex items-center gap-1 text-muted-foreground">
        <Wifi className="size-3" /> Connecting…
      </span>
    )
  return <span className="ml-auto rounded-md bg-muted px-1.5 py-0.5 font-medium text-muted-foreground">Simulated feed</span>
}
