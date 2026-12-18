import { useMemo, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { Target, Trash2, TrendingUp, Wallet } from 'lucide-react'
import { Chips } from '@/components/trading/instrument-picker'
import { StatusPill } from '@/components/trading/status-pill'
import { fmtCountdown, useNow } from '@/components/trading/use-now'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatPrice, getInstrument } from '@/lib/trading/instruments'
import { clearSignals, computeStats, DEMO_START_BALANCE, useAppState, type Outcome, type SignalRecord } from '@/lib/trading/store'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/history')({
  head: () => ({ meta: [{ title: 'History · Faisal Jutt Jenixa AI Trading' }] }),
  component: HistoryScreen,
})

const FILTERS = ['All', 'Pending', 'Win', 'Loss'] as const

function fmtDateTime(ts: number) {
  return new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function HistoryScreen() {
  const signals = useAppState((s) => s.signals)
  const trades = useAppState((s) => s.trades)
  const balance = useAppState((s) => s.balance)
  const now = useNow()
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All')

  const stats = useMemo(() => computeStats(signals), [signals])
  const buyStats = useMemo(() => computeStats(signals.filter((s) => s.direction === 'BUY')), [signals])
  const sellStats = useMemo(() => computeStats(signals.filter((s) => s.direction === 'SELL')), [signals])
  const tradeStats = useMemo(() => computeStats(trades), [trades])
  const pnl = trades.reduce((a, t) => a + (t.profit ?? 0), 0)

  const byInstrument = useMemo(() => {
    const map = new Map<string, SignalRecord[]>()
    for (const s of signals) map.set(s.symbol, [...(map.get(s.symbol) ?? []), s])
    return [...map.entries()]
      .map(([symbol, list]) => ({ symbol, ...computeStats(list) }))
      .filter((r) => r.wins + r.losses > 0)
      .sort((a, b) => b.wins + b.losses - (a.wins + a.losses))
      .slice(0, 6)
  }, [signals])

  const matches = (status: Outcome) => filter === 'All' || status === filter.toLowerCase()
  const visible = signals.filter((s) => matches(s.status))

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">History</h1>
          <p className="text-sm text-muted-foreground">Every signal is checked against the price 5 minutes after entry.</p>
        </div>
      </div>

      <Tabs defaultValue="signals">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="signals">Signals</TabsTrigger>
          <TabsTrigger value="demo">Demo trades</TabsTrigger>
        </TabsList>

        <TabsContent value="signals" className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat icon={<Target className="size-4" />} label="Accuracy" value={stats.accuracy === null ? '—' : `${stats.accuracy}%`} highlight />
            <Stat label="Wins" value={String(stats.wins)} tone="bull" />
            <Stat label="Losses" value={String(stats.losses)} tone="bear" />
            <Stat label="Pending" value={String(stats.pending)} />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <SplitStat label="BUY accuracy" acc={buyStats.accuracy} n={buyStats.wins + buyStats.losses} tone="bull" />
            <SplitStat label="SELL accuracy" acc={sellStats.accuracy} n={sellStats.wins + sellStats.losses} tone="bear" />
          </div>

          {byInstrument.length > 0 && (
            <section className="rounded-2xl border bg-card p-4" aria-labelledby="by-inst">
              <h2 id="by-inst" className="font-display text-sm font-bold">Accuracy by instrument</h2>
              <ul className="mt-3 space-y-2.5">
                {byInstrument.map((r) => (
                  <li key={r.symbol} className="text-xs">
                    <div className="mb-1 flex justify-between">
                      <span className="font-semibold">{r.symbol}</span>
                      <span className="num text-muted-foreground">
                        {r.accuracy}% · {r.wins}/{r.wins + r.losses}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${r.accuracy ?? 0}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="flex items-center justify-between gap-2">
            <Chips options={FILTERS} value={filter} onChange={setFilter} />
            {signals.length > 0 && <ClearButton />}
          </div>

          {visible.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-8 text-center">
              <p className="text-sm text-muted-foreground">
                {signals.length === 0 ? 'No signals recorded yet. Open the Signals screen and confirmed setups are logged automatically.' : 'No signals match this filter.'}
              </p>
              {signals.length === 0 && (
                <Button asChild className="mt-3" size="sm">
                  <Link to="/">Go to Signals</Link>
                </Button>
              )}
            </div>
          ) : (
            <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
              {visible.map((s) => {
                const inst = getInstrument(s.instrumentId)
                return (
                  <li key={s.id} className="flex items-center gap-3 px-4 py-3">
                    <span
                      className={cn(
                        'grid size-9 shrink-0 place-items-center rounded-xl text-[11px] font-bold',
                        s.direction === 'BUY' ? 'bg-bull/15 text-bull' : 'bg-bear/15 text-bear',
                      )}
                    >
                      {s.direction}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-sm font-semibold">
                        {s.symbol}
                        <span className="text-[10px] font-medium text-muted-foreground">{s.confidence}%</span>
                      </div>
                      <div className="num truncate text-[11px] text-muted-foreground">
                        {fmtDateTime(s.entryTime)} · {formatPrice(inst, s.entryPrice)}
                        {s.exitPrice !== undefined && ` → ${formatPrice(inst, s.exitPrice)}`}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {s.platform} · {s.auto ? 'Auto' : 'Manual'} · {s.source === 'live' ? 'Live feed' : 'Simulated feed'}
                      </div>
                    </div>
                    <StatusPill status={s.status} countdown={fmtCountdown(s.expiryTime - now)} />
                  </li>
                )
              })}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="demo" className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat icon={<Wallet className="size-4" />} label="Demo balance" value={`$${balance.toLocaleString('en-US', { maximumFractionDigits: 2 })}`} highlight />
            <Stat
              icon={<TrendingUp className="size-4" />}
              label="Net P/L"
              value={`${pnl >= 0 ? '+' : '-'}$${Math.abs(pnl).toFixed(2)}`}
              tone={pnl >= 0 ? 'bull' : 'bear'}
            />
            <Stat label="Win rate" value={tradeStats.accuracy === null ? '—' : `${tradeStats.accuracy}%`} />
            <Stat label="Trades" value={String(tradeStats.total)} />
          </div>
          <p className="text-xs text-muted-foreground">Demo account started with ${DEMO_START_BALANCE.toLocaleString()} in virtual funds. You can reset it in Settings.</p>
          {trades.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">No demo trades yet. Place a CALL or PUT from the Signals screen.</div>
          ) : (
            <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
              {trades.map((t) => {
                const inst = getInstrument(t.instrumentId)
                return (
                  <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                    <span
                      className={cn(
                        'grid size-9 shrink-0 place-items-center rounded-xl text-[11px] font-bold',
                        t.direction === 'BUY' ? 'bg-bull/15 text-bull' : 'bg-bear/15 text-bear',
                      )}
                    >
                      {t.direction === 'BUY' ? 'CALL' : 'PUT'}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold">
                        {t.symbol} <span className="num text-xs font-medium text-muted-foreground">${t.amount}</span>
                      </div>
                      <div className="num truncate text-[11px] text-muted-foreground">
                        {fmtDateTime(t.entryTime)} · {formatPrice(inst, t.entryPrice)}
                        {t.exitPrice !== undefined && ` → ${formatPrice(inst, t.exitPrice)}`}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <StatusPill status={t.status} countdown={fmtCountdown(t.expiryTime - now)} />
                      {t.profit !== undefined && (
                        <span className={cn('num text-[11px] font-semibold', t.profit > 0 ? 'text-bull' : t.profit < 0 ? 'text-bear' : 'text-muted-foreground')}>
                          {t.profit >= 0 ? '+' : '-'}${Math.abs(t.profit).toFixed(2)}
                        </span>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}

function Stat({ label, value, icon, tone, highlight }: { label: string; value: string; icon?: React.ReactNode; tone?: 'bull' | 'bear'; highlight?: boolean }) {
  return (
    <div className={cn('rounded-2xl border bg-card p-3', highlight && 'border-primary/40 bg-accent/40')}>
      <div className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className={cn('num mt-1 text-xl font-semibold', tone === 'bull' && 'text-bull', tone === 'bear' && 'text-bear')}>{value}</div>
    </div>
  )
}

function SplitStat({ label, acc, n, tone }: { label: string; acc: number | null; n: number; tone: 'bull' | 'bear' }) {
  return (
    <div className="rounded-2xl border bg-card p-3">
      <div className="flex justify-between text-[11px] text-muted-foreground">
        <span>{label}</span>
        <span className="num">{n} settled</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
        <div className={cn('h-full rounded-full', tone === 'bull' ? 'bg-bull' : 'bg-bear')} style={{ width: `${acc ?? 0}%` }} />
      </div>
      <div className="num mt-1 text-sm font-semibold">{acc === null ? '—' : `${acc}%`}</div>
    </div>
  )
}

function ClearButton() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="shrink-0 text-muted-foreground">
          <Trash2 /> Clear
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Clear signal history?</DialogTitle>
          <DialogDescription>This removes every recorded signal and resets accuracy tracking on this device. Demo trades are kept.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button variant="destructive" onClick={clearSignals}>
              Clear history
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
