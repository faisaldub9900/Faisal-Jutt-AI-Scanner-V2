import { useMemo, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { AlertTriangle, Camera, CheckCircle2, Crosshair, ImagePlus, ScanSearch, ShieldAlert, Target, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CandleChart } from '@/components/trading/candle-chart'
import { DtcTrendScanner } from '@/components/trading/dtc-indicator'
import { computeSeries } from '@/lib/trading/signals'
import { getInstrument } from '@/lib/trading/instruments'
import { simCandles } from '@/lib/trading/market'
import { useSettings } from '@/lib/trading/store'
import { useMarketFeed } from '@/lib/trading/feed'
import { detectPatternSetups, smartMoneyZones } from '@/lib/trading/smc'

export const Route = createFileRoute('/scanner')({
  head: () => ({ meta: [{ title: 'Smart Money Concepts & AI Scanner · Jenixa AI' }] }),
  component: ScannerScreen,
})

function ScannerScreen() {
  const settings = useSettings()
  const inst = getInstrument(settings.instrumentId)
  const feed = useMarketFeed(inst, settings)
  const candles = feed.candles.length ? feed.candles : simCandles(inst, 230)
  const zones = useMemo(() => smartMoneyZones(candles), [candles])
  const series = useMemo(() => computeSeries(candles), [candles])
  const patternSetups = useMemo(() => detectPatternSetups(candles, zones), [candles, zones])
  const tradeSetup = useMemo(() => {
    if (candles.length < 30) return null
    const last = candles[candles.length - 2] ?? candles[candles.length - 1]
    const i = candles.indexOf(last)
    const fast = series.ema9[i], slow = series.ema21[i], trend = series.ema200[i]
    const rsi = series.rsi[i], macd = series.hist[i]
    if (fast == null || slow == null || trend == null || rsi == null || macd == null) return null
    const bullish = fast > slow && last.close > trend && macd > 0 && rsi >= 50 && rsi < 75
    const bearish = fast < slow && last.close < trend && macd < 0 && rsi <= 50 && rsi > 25
    const direction = bullish ? 'BUY' : bearish ? 'SELL' : 'WAIT'
    const agree = [fast > slow ? 1 : -1, last.close > trend ? 1 : -1, macd > 0 ? 1 : -1, rsi >= 50 ? 1 : -1].filter(v => v === (bullish ? 1 : bearish ? -1 : 0)).length
    const confidence = direction === 'WAIT' ? 0 : Math.round((agree / 4) * 100)
    const recent = candles.slice(-15, -1)
    const avgRange = recent.reduce((sum, c) => sum + (c.high - c.low), 0) / Math.max(1, recent.length)
    const risk = Math.max(avgRange * 1.5, Math.abs(last.close) * 0.0005)
    const entry = last.close
    const stop = direction === 'BUY' ? entry - risk : direction === 'SELL' ? entry + risk : entry
    const sign = direction === 'BUY' ? 1 : direction === 'SELL' ? -1 : 0
    return { direction, confidence, entry, stop, tp1: entry + sign * risk, tp2: entry + sign * risk * 2, tp3: entry + sign * risk * 3, reason: direction === 'WAIT' ? 'Trend, momentum and RSI are not aligned. Wait for confirmation.' : `${direction} bias: EMA trend, MACD momentum and RSI are aligned.` }
  }, [candles, series])
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ direction: string; confidence: number; explanation: string } | null>(null)
  const [error, setError] = useState('')

  const chooseFile = (f?: File) => {
    if (!f) return
    if (!f.type.startsWith('image/')) { setError('Please choose a chart screenshot image.'); return }
    if (f.size > 8 * 1024 * 1024) { setError('Image must be 8 MB or smaller.'); return }
    setFile(f); setPreview(URL.createObjectURL(f)); setResult(null); setError('')
  }
  const scanImage = async () => {
    if (!file) return
    setBusy(true); setError(''); setResult(null)
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file)
      })
      const response = await fetch('/api/screenshot/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ imageDataUrl: dataUrl, mimeType: file.type }) })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Screenshot analysis is not configured yet.')
      setResult(payload)
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not scan this screenshot.') }
    finally { setBusy(false) }
  }

  return <div className="space-y-4">
    <div><div className="flex items-center gap-2"><ScanSearch className="size-6 text-primary"/><h1 className="font-display text-2xl font-bold">SMC & AI Chart Scanner</h1></div><p className="mt-1 text-sm text-muted-foreground">Upload an IQ Option, Quotex, Pocket Option or TradingView chart screenshot for visual analysis.</p></div>
    <section className="space-y-3 rounded-2xl border bg-card p-3">
      <div className="flex items-center gap-2 font-semibold"><ImagePlus className="size-4 text-primary"/> Screenshot analysis</div>
      <label className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed bg-muted/40 p-4 text-center">
        {preview ? <img src={preview} alt="Uploaded chart screenshot preview" className="max-h-64 max-w-full rounded-lg object-contain"/> : <><Camera className="size-8 text-muted-foreground"/><span className="text-sm font-medium">Tap to upload chart screenshot</span><span className="text-xs text-muted-foreground">PNG, JPG or WEBP · max 8 MB</span></>}
        <input className="sr-only" type="file" accept="image/*" onChange={(e) => chooseFile(e.target.files?.[0])}/>
      </label>
      {file && <div className="flex items-center justify-between text-xs text-muted-foreground"><span className="truncate">{file.name}</span><button onClick={() => {setFile(null);setPreview('');setResult(null)}} aria-label="Remove screenshot"><X className="size-4"/></button></div>}
      <Button className="w-full" disabled={!file || busy} onClick={scanImage}><Upload className="mr-2 size-4"/>{busy ? 'Scanning screenshot…' : 'Analyze screenshot'}</Button>
      {result && <div className="rounded-xl border p-3"><div className="flex items-center gap-2"><CheckCircle2 className="size-4 text-bull"/><b>{result.direction} · {result.confidence}% confidence</b></div><p className="mt-2 text-sm text-muted-foreground">{result.explanation}</p></div>}
      {error && <p className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">{error}</p>}
      <p className="flex gap-2 rounded-lg bg-muted p-2.5 text-[11px] text-muted-foreground"><ShieldAlert className="size-4 shrink-0"/> Screenshot AI requires a vision-provider endpoint and key configured on Netlify. Without that connection, the app will not invent a BUY/SELL result.</p>
    </section>
    <section className="space-y-3 rounded-2xl border bg-card p-3">
      <div className="flex items-center gap-2"><Crosshair className="size-4 text-primary"/><h2 className="font-display text-lg font-bold">Smart Money Concepts · Chart</h2></div>
      <p className="text-xs text-muted-foreground">Detected zones are drawn directly over the candlesticks. Feed: {feed.status === 'live' ? 'LIVE market data' : 'SIMULATED fallback data'}.</p>
      <CandleChart candles={candles} series={series} digits={inst.digits} theme={settings.theme} showEma200={true} customEmaPeriods={settings.emaPeriods} emaColors={settings.emaColors} smcZones={zones} />
    </section>
    <section className="space-y-3 rounded-2xl border bg-card p-3">
      <div className="flex items-center gap-2"><Crosshair className="size-4 text-primary"/><h2 className="font-display text-lg font-bold">Smart Money Concepts · Zones</h2></div>
      <p className="text-xs text-muted-foreground">Order blocks, support/resistance and liquidity areas from the selected instrument's current candle series. Feed: {feed.status === 'live' ? 'LIVE market data' : 'SIMULATED fallback data'}.</p>
      <div className="space-y-2">{zones.map((z, i) => <div key={`${z.kind}-${i}`} className="rounded-xl border p-3"><div className="flex items-center justify-between gap-2"><b className="text-sm">{z.kind}</b><span className="num text-xs text-primary">{z.low.toFixed(inst.digits)} – {z.high.toFixed(inst.digits)}</span></div><p className="mt-1 text-xs text-muted-foreground">{z.note}</p></div>)}</div>
    </section>
    <section className="space-y-3 rounded-2xl border bg-card p-3">
      <div className="flex items-center gap-2"><ScanSearch className="size-4 text-primary"/><h2 className="font-display text-lg font-bold">AI Pattern Scanner · Order Block + Liquidity Trap</h2></div>
      <p className="text-xs text-muted-foreground">Automatically checks the latest fully closed candle for order-block rejection and liquidity sweep / false-breakout patterns. No signal is shown until the candle confirms.</p>
      <CandleChart candles={candles} series={series} digits={inst.digits} theme={settings.theme} showEma200={true} customEmaPeriods={[9, 21, 200]} smcZones={zones} markers={patternSetups.filter(p => p.direction !== 'WAIT' && p.candleTime != null).map(p => ({ time: p.candleTime!, direction: p.direction as 'BUY' | 'SELL' }))} />
      <div className="grid gap-3 sm:grid-cols-2">{patternSetups.map((p) => <div key={p.pattern} className="rounded-xl border p-3 space-y-2">
        <div className="flex items-center justify-between gap-2"><b className="text-sm">{p.pattern}</b><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${p.direction === 'BUY' ? 'bg-emerald-500/15 text-bull' : p.direction === 'SELL' ? 'bg-rose-500/15 text-bear' : 'bg-muted text-muted-foreground'}`}>{p.direction}</span></div>
        <p className="text-xs text-muted-foreground">{p.reason}</p>
        {p.direction !== 'WAIT' ? <div className="grid grid-cols-2 gap-2 text-xs">{[['Entry',p.entry],['Stop Loss',p.stop],['TP1',p.tp1],['TP2',p.tp2]].map(([label,value]) => <div key={String(label)} className="rounded-lg bg-muted/60 p-2"><span className="text-muted-foreground">{label}</span><div className="num font-semibold">{Number(value).toFixed(inst.digits)}</div></div>)}</div> : <p className="text-[11px] text-muted-foreground">Waiting for a valid confirmed setup.</p>}
        <p className="text-[10px] text-muted-foreground">Rule-based check · {p.confidence ? `${p.confidence}% pattern score` : 'No confirmed signal'}</p>
      </div>)}</div>
      <p className="flex gap-2 rounded-lg bg-muted p-2.5 text-[11px] text-muted-foreground"><ShieldAlert className="size-4 shrink-0"/> Pattern detection is rule-based, not a trained AI prediction. It checks closed candles only; simulated fallback prices may be used when the live feed is unavailable. Confirm independently before trading.</p>
    </section>
    <section className="space-y-3 rounded-2xl border bg-card p-3">
      <div className="flex items-center gap-2"><Target className="size-4 text-primary"/><h2 className="font-display text-lg font-bold">AI Trade Setup Chart</h2></div>
      <p className="text-xs text-muted-foreground">A separate trade-planning view under Smart Money Concepts, using the selected instrument's candle feed.</p>
      <CandleChart candles={candles} series={series} digits={inst.digits} theme={settings.theme} showEma200={true} customEmaPeriods={[9, 21, 200]} smcZones={zones} />
      {tradeSetup ? <>
        <div className="flex items-center justify-between rounded-xl border p-3"><div><p className="text-xs text-muted-foreground">Calculated setup</p><b className={tradeSetup.direction === 'BUY' ? 'text-bull text-lg' : tradeSetup.direction === 'SELL' ? 'text-bear text-lg' : 'text-lg'}>{tradeSetup.direction}</b></div><div className="text-right"><p className="text-xs text-muted-foreground">Rule confluence</p><b className="num">{tradeSetup.confidence}%</b></div></div>
        {tradeSetup.direction !== 'WAIT' ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {[['Entry', tradeSetup.entry], ['Stop Loss', tradeSetup.stop], ['Take Profit 1', tradeSetup.tp1], ['Take Profit 2', tradeSetup.tp2], ['Take Profit 3', tradeSetup.tp3]].map(([label, value]) => <div key={String(label)} className="rounded-xl border p-3"><p className="text-[11px] text-muted-foreground">{label}</p><b className="num text-sm">{Number(value).toFixed(inst.digits)}</b></div>)}
        </div> : <p className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">No entry, stop-loss or take-profit levels: wait until the trend and momentum align.</p>}
        <p className="text-xs text-muted-foreground">{tradeSetup.reason}</p>
      </> : <p className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">Not enough candle data to calculate a setup yet.</p>}
      <p className="flex gap-2 rounded-lg bg-muted p-2.5 text-[11px] text-muted-foreground"><ShieldAlert className="size-4 shrink-0"/> یہ حسابی تکنیکی اندازہ ہے، حقیقی AI prediction یا مالی مشورہ نہیں۔ Live feed بند ہو تو قیمتیں simulated ہو سکتی ہیں۔ ٹریڈ سے پہلے خود تصدیق کریں؛ منافع کی ضمانت نہیں۔</p>
    </section>
    <p className="flex gap-2 rounded-xl border border-dashed p-3 text-[11px] text-muted-foreground"><AlertTriangle className="size-4 shrink-0 text-primary"/> Zones are algorithmic estimates, not confirmed institutional orders. Verify with live prices and price action. No signal guarantees profit.</p>
    <DtcTrendScanner candles={candles} series={series} digits={inst.digits} theme={settings.theme} feedStatus={feed.status} />
  </div>
}
