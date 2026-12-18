import { useEffect, useMemo, useRef, useState } from 'react'
import { Minus, Plus, RotateCcw } from 'lucide-react'
import type { Candle } from '@/lib/trading/market'
import type { Series } from '@/lib/trading/signals'
import { ema } from '@/lib/trading/indicators'
import type { SmcZone } from '@/lib/trading/smc'

export interface ChartMarker {
  time: number
  direction: 'BUY' | 'SELL'
}

interface Props {
  candles: Candle[]
  series: Series
  digits: number
  theme: string
  showEma200: boolean
  markers?: ChartMarker[]
  customEmaPeriods?: number[]
  ribbonDirection?: 'BUY' | 'SELL' | 'WAIT'
  smcZones?: SmcZone[]
  tradePlan?: { direction: 'BUY' | 'SELL'; entry: number; stop: number; targets: number[] }
}

const PRICE_AXIS = 64

function readColors(el: HTMLElement) {
  const cs = getComputedStyle(el)
  const v = (n: string) => cs.getPropertyValue(n).trim()
  return {
    bull: v('--bull'),
    bear: v('--bear'),
    grid: v('--chart-grid'),
    text: v('--muted-foreground'),
    fg: v('--foreground'),
    bg: v('--card'),
    ema9: v('--chart-1'),
    ema21: v('--chart-2'),
    ema200: v('--chart-3'),
    border: v('--border'),
  }
}

export function CandleChart({ candles, series, digits, theme, showEma200, markers = [], customEmaPeriods = [9, 21, 200], ribbonDirection = 'WAIT', smcZones = [], tradePlan }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(60)
  const [offset, setOffset] = useState(0) // candles scrolled back from the latest
  const [cross, setCross] = useState<{ x: number; y: number } | null>(null)
  const [size, setSize] = useState({ w: 360, h: 420 })
  const drag = useRef<{ x: number; offset: number; moved: boolean } | null>(null)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const maxOffset = Math.max(0, candles.length - visible)
  const off = Math.min(offset, maxOffset)
  const end = candles.length - off
  const start = Math.max(0, end - visible)

  // Hover info
  const plotW = size.w - PRICE_AXIS
  const step = plotW / visible
  const hoverIdx = cross ? Math.min(end - 1, Math.max(start, start + Math.floor(cross.x / step))) : end - 1
  const hc = candles[hoverIdx]
  const customEma = useMemo(() => { const closes = candles.map(c => c.close); return customEmaPeriods.filter(p => Number.isInteger(p) && p > 0 && p <= 500 && (p !== 200 || showEma200)).map(period => ({ period, values: ema(closes, period) })) }, [candles, customEmaPeriods, showEma200])

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap || candles.length === 0) return
    const dpr = window.devicePixelRatio || 1
    const { w, h } = size
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    canvas.style.width = `${w}px`
    canvas.style.height = `${h}px`
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const c = readColors(wrap)
    const font = '10px "JetBrains Mono", ui-monospace, monospace'
    ctx.font = font

    const priceH = Math.round(h * 0.62)
    const gap = 8
    const rsiH = Math.round(h * 0.17)
    const macdTop = priceH + gap + rsiH + gap
    const macdH = h - macdTop - 14
    const rsiTop = priceH + gap

    const slice = candles.slice(start, end)
    const idxX = (i: number) => (i - start) * step + step / 2

    // ---- price pane
    const vals: number[] = []
    for (let i = start; i < end; i++) {
      vals.push(candles[i].high, candles[i].low)
      for (const s of [series.ema9[i], series.ema21[i], showEma200 ? series.ema200[i] : null, ...customEma.map(e => e.values[i])]) if (s != null) vals.push(s)
      for (const z of smcZones) vals.push(z.low, z.high)
      if (tradePlan) vals.push(tradePlan.entry, tradePlan.stop, ...tradePlan.targets)
    }
    let hi = Math.max(...vals)
    let lo = Math.min(...vals)
    const pad = (hi - lo) * 0.08 || hi * 0.001
    hi += pad
    lo -= pad
    const py = (p: number) => 6 + ((hi - p) / (hi - lo)) * (priceH - 12)

    // grid
    ctx.strokeStyle = c.grid
    ctx.lineWidth = 1
    ctx.fillStyle = c.text
    ctx.textBaseline = 'middle'
    for (let g = 0; g <= 5; g++) {
      const p = lo + ((hi - lo) * g) / 5
      const y = Math.round(py(p)) + 0.5
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(plotW, y)
      ctx.stroke()
      ctx.fillText(p.toFixed(digits), plotW + 6, y)
    }
    for (let i = start; i < end; i++) {
      if (new Date(candles[i].time).getMinutes() % 15 === 0) {
        const x = Math.round(idxX(i)) + 0.5
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, h - 14)
        ctx.stroke()
        const d = new Date(candles[i].time)
        ctx.fillText(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, x - 14, h - 6)
      }
    }

    // DTC-style risk/reward boxes: green target area and red stop area.
    if (tradePlan) {
      const left = Math.max(8, plotW * 0.18)
      const right = plotW - 2
      const entryY = py(tradePlan.entry)
      const stopY = py(tradePlan.stop)
      const farTarget = tradePlan.targets[tradePlan.targets.length - 1]
      const targetY = py(farTarget)
      const greenTop = Math.min(entryY, targetY)
      const greenBottom = Math.max(entryY, targetY)
      const redTop = Math.min(entryY, stopY)
      const redBottom = Math.max(entryY, stopY)
      ctx.fillStyle = tradePlan.direction === 'BUY' ? 'rgba(22,163,74,0.14)' : 'rgba(22,163,74,0.10)'
      ctx.fillRect(left, greenTop, right - left, Math.max(2, greenBottom - greenTop))
      ctx.fillStyle = 'rgba(244,63,94,0.16)'
      ctx.fillRect(left, redTop, right - left, Math.max(2, redBottom - redTop))
      ctx.setLineDash([4, 3]); ctx.lineWidth = 1
      ctx.strokeStyle = 'rgba(22,163,74,0.7)'; ctx.beginPath(); ctx.moveTo(left, targetY); ctx.lineTo(right, targetY); ctx.stroke()
      tradePlan.targets.forEach((target, index) => { const y = py(target); ctx.strokeStyle = 'rgba(22,163,74,0.48)'; ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke(); ctx.fillStyle = '#15803d'; ctx.font = 'bold 9px sans-serif'; ctx.fillText(`TP${index + 1}`, right - 25, Math.max(10, y - 3)) })
      ctx.strokeStyle = 'rgba(244,63,94,0.75)'; ctx.beginPath(); ctx.moveTo(left, stopY); ctx.lineTo(right, stopY); ctx.stroke()
      ctx.fillStyle = '#e11d48'; ctx.font = 'bold 9px sans-serif'; ctx.fillText('SL', right - 16, Math.max(10, stopY - 3))
      ctx.strokeStyle = 'rgba(148,163,184,0.8)'; ctx.beginPath(); ctx.moveTo(left, entryY); ctx.lineTo(right, entryY); ctx.stroke()
      ctx.fillStyle = '#64748b'; ctx.fillText('ENTRY', right - 34, Math.max(10, entryY - 3))
      ctx.setLineDash([])
    }

    // SMC zones are rendered behind candles and EMA lines.
    for (const z of smcZones) {
      const top = py(z.high), bottom = py(z.low)
      const isBull = z.kind === 'Bullish Order Block' || z.kind === 'Support' || z.kind === 'Liquidity Low'
      ctx.fillStyle = isBull ? 'rgba(16,185,129,0.12)' : 'rgba(244,63,94,0.12)'
      ctx.fillRect(0, top, plotW, Math.max(2, bottom - top))
      ctx.strokeStyle = isBull ? 'rgba(16,185,129,0.65)' : 'rgba(244,63,94,0.65)'
      ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(plotW, top); ctx.moveTo(0, bottom); ctx.lineTo(plotW, bottom); ctx.stroke(); ctx.setLineDash([])
      ctx.fillStyle = isBull ? c.bull : c.bear; ctx.font = '9px sans-serif'; ctx.fillText(z.kind, 5, Math.max(10, Math.min(priceH - 8, top + 9))); ctx.font = font
    }

    // Sideways breakout candle colors: blue for confirmed upside break,
    // yellow for confirmed downside break. Only fully closed candles qualify.
    const breakoutColors = new Map<number, string>()
    const closes = candles.map(v => v.close)
    const fastLine = ema(closes, 9)
    const slowLine = ema(closes, 21)
    for (let i = 32; i < candles.length - 1; i++) {
      const prior = candles.slice(i - 12, i)
      const baseline = candles.slice(i - 32, i - 12)
      const recentRange = prior.reduce((sum, v) => sum + v.high - v.low, 0) / prior.length
      const baseRange = baseline.reduce((sum, v) => sum + v.high - v.low, 0) / baseline.length
      const rangeHigh = Math.max(...prior.map(v => v.high))
      const rangeLow = Math.min(...prior.map(v => v.low))
      const candle = candles[i]
      const compressed = recentRange < baseRange * 0.8
      const fastValue = fastLine[i]
      const slowValue = slowLine[i]
      if (fastValue != null && slowValue != null) {
        if (compressed && candle.close > rangeHigh && fastValue > slowValue) breakoutColors.set(i, '#258BFF')
        else if (compressed && candle.close < rangeLow && fastValue < slowValue) breakoutColors.set(i, '#F2C230')
      }
    }

    // candles
    const bw = Math.max(1, step * 0.66)
    slice.forEach((cd, k) => {
      const i = start + k
      const x = idxX(i)
      const up = cd.close >= cd.open
      ctx.strokeStyle = ctx.fillStyle = breakoutColors.get(i) ?? (up ? c.bull : c.bear)
      ctx.beginPath()
      ctx.moveTo(Math.round(x) + 0.5, py(cd.high))
      ctx.lineTo(Math.round(x) + 0.5, py(cd.low))
      ctx.stroke()
      const top = py(Math.max(cd.open, cd.close))
      const bh = Math.max(1, py(Math.min(cd.open, cd.close)) - top)
      ctx.fillRect(x - bw / 2, top, bw, bh)
    })

    const line = (arr: (number | null)[], color: string, y: (v: number) => number, width = 1.4) => {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.beginPath()
      let started = false
      for (let i = start; i < end; i++) {
        const v = arr[i]
        if (v == null) continue
        if (!started) ctx.moveTo(idxX(i), y(v))
        else ctx.lineTo(idxX(i), y(v))
        started = true
      }
      ctx.stroke()
      ctx.lineWidth = 1
    }
    const palette = [c.ema9, c.ema21, c.ema200, '#e879f9', '#f59e0b', '#22d3ee', '#a3e635']
    customEma.forEach((item, index) => {
      const ribbonColor = ribbonDirection === 'BUY' ? '#16a34a' : ribbonDirection === 'SELL' ? '#dc2626' : palette[index % palette.length]
      line(item.values, ribbonColor, py, ribbonDirection === 'WAIT' ? 1.1 : 1.45)
    })

    // signal markers
    for (const m of markers) {
      const i = candles.findIndex((cd) => cd.time === m.time)
      if (i < start || i >= end) continue
      const x = idxX(i)
      const buy = m.direction === 'BUY'
      const y = buy ? py(candles[i].low) + 10 : py(candles[i].high) - 10
      ctx.fillStyle = buy ? c.bull : c.bear
      ctx.beginPath()
      if (buy) {
        ctx.moveTo(x, y - 5)
        ctx.lineTo(x - 5, y + 4)
        ctx.lineTo(x + 5, y + 4)
      } else {
        ctx.moveTo(x, y + 5)
        ctx.lineTo(x - 5, y - 4)
        ctx.lineTo(x + 5, y - 4)
      }
      ctx.fill()
    }

    // last price line
    if (off === 0) {
      const last = candles[candles.length - 1]
      const y = Math.round(py(last.close)) + 0.5
      const col = last.close >= last.open ? c.bull : c.bear
      ctx.setLineDash([3, 3])
      ctx.strokeStyle = col
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(plotW, y)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = col
      ctx.fillRect(plotW + 1, y - 8, PRICE_AXIS - 2, 16)
      ctx.fillStyle = c.bg
      ctx.fillText(last.close.toFixed(digits), plotW + 5, y)
    }

    // ---- RSI pane
    const ry = (v: number) => rsiTop + ((100 - v) / 100) * rsiH
    ctx.fillStyle = c.grid
    ctx.fillRect(0, ry(70), plotW, ry(30) - ry(70))
    ctx.strokeStyle = c.border
    ctx.beginPath()
    ctx.moveTo(0, rsiTop - gap / 2)
    ctx.lineTo(w, rsiTop - gap / 2)
    ctx.stroke()
    ctx.fillStyle = c.text
    ;[70, 30].forEach((lv) => ctx.fillText(String(lv), plotW + 6, ry(lv)))
    line(series.rsi, c.ema200, ry, 1.3)
    ctx.fillText('RSI 14', 4, rsiTop + 8)

    // ---- MACD pane
    const mvals: number[] = []
    for (let i = start; i < end; i++) for (const v of [series.macd[i], series.signal[i], series.hist[i]]) if (v != null) mvals.push(v)
    const mmax = Math.max(1e-12, ...mvals.map(Math.abs))
    const my = (v: number) => macdTop + macdH / 2 - (v / mmax) * (macdH / 2 - 2)
    ctx.strokeStyle = c.border
    ctx.beginPath()
    ctx.moveTo(0, macdTop - gap / 2)
    ctx.lineTo(w, macdTop - gap / 2)
    ctx.stroke()
    for (let i = start; i < end; i++) {
      const v = series.hist[i]
      if (v == null) continue
      ctx.fillStyle = v >= 0 ? c.bull : c.bear
      ctx.globalAlpha = 0.55
      const y0 = my(0)
      ctx.fillRect(idxX(i) - bw / 2, Math.min(y0, my(v)), bw, Math.max(1, Math.abs(my(v) - y0)))
      ctx.globalAlpha = 1
    }
    line(series.macd, c.ema21, my, 1.2)
    line(series.signal, c.ema9, my, 1.2)
    ctx.fillStyle = c.text
    ctx.fillText('MACD 12 26 9', 4, macdTop + 8)

    // crosshair
    if (cross) {
      const x = Math.round(idxX(hoverIdx)) + 0.5
      ctx.strokeStyle = c.text
      ctx.setLineDash([2, 3])
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h - 14)
      if (cross.y < priceH) {
        ctx.moveTo(0, cross.y + 0.5)
        ctx.lineTo(plotW, cross.y + 0.5)
      }
      ctx.stroke()
      ctx.setLineDash([])
      if (cross.y < priceH) {
        const p = hi - ((cross.y - 6) / (priceH - 12)) * (hi - lo)
        ctx.fillStyle = c.fg
        ctx.fillRect(plotW + 1, cross.y - 8, PRICE_AXIS - 2, 16)
        ctx.fillStyle = c.bg
        ctx.fillText(p.toFixed(digits), plotW + 5, cross.y)
      }
    }
  }, [candles, series, size, start, end, off, step, plotW, digits, theme, showEma200, markers, cross, hoverIdx, customEma, smcZones, ribbonDirection])

  const onPointerDown = (e: React.PointerEvent) => {
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, offset: off, moved: false }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const rect = wrapRef.current!.getBoundingClientRect()
    const d = drag.current
    if (d) {
      const dx = e.clientX - d.x
      if (Math.abs(dx) > 6) d.moved = true
      if (d.moved) {
        setCross(null)
        setOffset(Math.max(0, Math.min(maxOffset, Math.round(d.offset + dx / step))))
        return
      }
    }
    if (e.pointerType === 'mouse' || d) setCross({ x: e.clientX - rect.left, y: e.clientY - rect.top })
  }
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (d && !d.moved && e.pointerType !== 'mouse') {
      const rect = wrapRef.current!.getBoundingClientRect()
      setCross((prev) => (prev ? null : { x: e.clientX - rect.left, y: e.clientY - rect.top }))
    }
  }

  const fmt = (n: number) => n.toFixed(digits)

  return (
    <div className="relative">
      <div className="flex items-center gap-x-3 gap-y-1 flex-wrap px-1 pb-2 text-[11px] num text-muted-foreground min-h-8">
        {hc ? (
          <>
            <span>O <b className="text-foreground font-medium">{fmt(hc.open)}</b></span>
            <span>H <b className="text-foreground font-medium">{fmt(hc.high)}</b></span>
            <span>L <b className="text-foreground font-medium">{fmt(hc.low)}</b></span>
            <span>C <b className={hc.close >= hc.open ? 'text-bull font-medium' : 'text-bear font-medium'}>{fmt(hc.close)}</b></span>
          </>
        ) : null}
        <span className="ml-auto flex gap-2">
          {customEmaPeriods.map(p => <span key={p}>EMA{p}</span>)}
        </span>
      </div>
      <div
        ref={wrapRef}
        className="relative h-[400px] sm:h-[460px] w-full touch-pan-y select-none cursor-crosshair"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setCross(null)}
        role="img"
        aria-label="1-minute candlestick chart with EMA 9, EMA 21, EMA 200, RSI 14 and MACD"
      >
        {candles.length === 0 ? (
          <div className="absolute inset-0 animate-pulse rounded-lg bg-muted motion-reduce:animate-none" />
        ) : (
          <canvas ref={canvasRef} className="absolute inset-0" />
        )}
      </div>
      <div className="absolute right-[68px] top-10 flex flex-col gap-1">
        <ChartButton label="Zoom in" onClick={() => setVisible((v) => Math.max(20, Math.round(v * 0.75)))}>
          <Plus className="size-3.5" />
        </ChartButton>
        <ChartButton label="Zoom out" onClick={() => setVisible((v) => Math.min(200, Math.round(v * 1.33)))}>
          <Minus className="size-3.5" />
        </ChartButton>
        {off > 0 && (
          <ChartButton label="Back to latest candle" onClick={() => setOffset(0)}>
            <RotateCcw className="size-3.5" />
          </ChartButton>
        )}
      </div>
    </div>
  )
}

function ChartButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-7 place-items-center rounded-md border bg-card/85 text-muted-foreground backdrop-blur transition-colors hover:text-foreground motion-reduce:transition-none"
    >
      {children}
    </button>
  )
}
