import { useEffect, useMemo, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowDownRight, ArrowUpRight, Hourglass, Search } from 'lucide-react'
import { Chips, MarketBadge } from '@/components/trading/instrument-picker'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { CATEGORIES, formatPrice, INSTRUMENTS, isMarketOpen, PLATFORMS, type Category, type Instrument, type MarketType } from '@/lib/trading/instruments'
import { simCandles } from '@/lib/trading/market'
import { analyze, type Direction } from '@/lib/trading/signals'
import { updateSettings, useSettings } from '@/lib/trading/store'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/markets')({
  head: () => ({ meta: [{ title: 'Markets · Faisal Jutt Jenixa AI Trading' }] }),
  component: MarketsScreen,
})

interface Row {
  inst: Instrument
  price: number
  change: number
  spark: number[]
  direction: Direction
  confidence: number
  open: boolean
}

function scan(list: Instrument[]): Row[] {
  const now = Date.now()
  return list.map((inst) => {
    const candles = simCandles(inst, 230, now)
    const a = analyze(candles)
    const price = candles[candles.length - 1].close
    const ref = candles[candles.length - 61].close
    return {
      inst,
      price,
      change: ((price - ref) / ref) * 100,
      spark: candles.slice(-40).map((c) => c.close),
      direction: a?.direction ?? 'WAIT',
      confidence: a?.confidence ?? 0,
      open: isMarketOpen(inst, new Date(now)),
    }
  })
}

function MarketsScreen() {
  const settings = useSettings()
  const navigate = useNavigate()
  const [market, setMarket] = useState<MarketType | 'All'>('All')
  const [cat, setCat] = useState<Category | 'All'>('All')
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)

  const list = useMemo(
    () => INSTRUMENTS.filter((i) => i.platforms.includes(settings.platform)),
    [settings.platform],
  )

  useEffect(() => {
    setRows(null)
    // Defer so the skeleton paints before the scan runs
    const t = window.setTimeout(() => setRows(scan(list)), 30)
    const id = window.setInterval(() => setRows(scan(list)), 15_000)
    return () => {
      window.clearTimeout(t)
      window.clearInterval(id)
    }
  }, [list])

  const filtered = (rows ?? []).filter(
    (r) =>
      (market === 'All' || r.inst.market === market) &&
      (cat === 'All' || r.inst.category === cat) &&
      (q === '' || `${r.inst.symbol} ${r.inst.name}`.toLowerCase().includes(q.toLowerCase())),
  )
  const active = filtered.filter((r) => r.open && r.direction !== 'WAIT').length

  return (
    <div className="space-y-3">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Markets</h1>
        <p className="text-sm text-muted-foreground">
          Signal scanner across {list.length} {settings.platform} instruments · {rows ? `${active} active setups` : 'scanning…'}
        </p>
      </div>
      <Chips options={PLATFORMS} value={settings.platform} onChange={(p) => updateSettings({ platform: p })} />
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search instruments" className="pl-9" aria-label="Search instruments" />
      </div>
      <Chips options={['All', 'OTC', 'Real'] as const} value={market} onChange={setMarket} />
      <Chips options={['All', ...CATEGORIES] as const} value={cat} onChange={setCat} />

      <ul className="space-y-2">
        {rows === null &&
          Array.from({ length: 6 }).map((_, i) => (
            <li key={i}>
              <Skeleton className="h-[68px] rounded-2xl" />
            </li>
          ))}
        {rows !== null && filtered.length === 0 && (
          <li className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">No instruments match these filters.</li>
        )}
        {filtered.map((r) => (
          <li key={r.inst.id}>
            <button
              type="button"
              onClick={() => {
                updateSettings({ instrumentId: r.inst.id })
                void navigate({ to: '/' })
              }}
              className="flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left transition-colors hover:border-primary/50 motion-reduce:transition-none"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold">{r.inst.symbol}</span>
                  <MarketBadge inst={r.inst} />
                </div>
                <div className="truncate text-xs text-muted-foreground">{r.inst.category}</div>
              </div>
              <Sparkline values={r.spark} up={r.change >= 0} />
              <div className="w-24 text-right">
                <div className="num text-sm font-semibold">{formatPrice(r.inst, r.price)}</div>
                <div className={cn('num text-[11px]', r.change >= 0 ? 'text-bull' : 'text-bear')}>
                  {r.change >= 0 ? '+' : ''}
                  {r.change.toFixed(2)}%
                </div>
              </div>
              <SignalChip row={r} />
            </button>
          </li>
        ))}
      </ul>
      <p className="text-center text-[11px] text-muted-foreground">Scanner uses the simulated feed and refreshes every 15 seconds. Open an instrument for the full analysis.</p>
    </div>
  )
}

function SignalChip({ row }: { row: Row }) {
  if (!row.open) return <span className="w-14 text-center text-[10px] font-semibold uppercase text-muted-foreground">Closed</span>
  const d = row.direction
  return (
    <span
      className={cn(
        'flex w-14 flex-col items-center rounded-lg py-1 text-[10px] font-bold',
        d === 'BUY' && 'bg-bull/15 text-bull',
        d === 'SELL' && 'bg-bear/15 text-bear',
        d === 'WAIT' && 'bg-muted text-muted-foreground',
      )}
    >
      {d === 'BUY' ? <ArrowUpRight className="size-3.5" /> : d === 'SELL' ? <ArrowDownRight className="size-3.5" /> : <Hourglass className="size-3.5" />}
      {d}
    </span>
  )
}

function Sparkline({ values, up }: { values: number[]; up: boolean }) {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 60},${22 - ((v - min) / (max - min || 1)) * 20}`).join(' ')
  return (
    <svg viewBox="0 0 60 24" className="hidden h-6 w-16 min-[380px]:block" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={up ? 'var(--bull)' : 'var(--bear)'} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  )
}
