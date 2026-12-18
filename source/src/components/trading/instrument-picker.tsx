import { useMemo, useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Input } from '@/components/ui/input'
import { CATEGORIES, INSTRUMENTS, isMarketOpen, type Category, type Instrument, type MarketType, type Platform } from '@/lib/trading/instruments'
import { cn } from '@/lib/utils'

interface Props {
  current: Instrument
  platform: Platform
  onSelect: (inst: Instrument) => void
}

export function InstrumentPicker({ current, platform, onSelect }: Props) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [market, setMarket] = useState<MarketType | 'All'>('All')
  const [cat, setCat] = useState<Category | 'All'>('All')

  const list = useMemo(
    () =>
      INSTRUMENTS.filter(
        (i) =>
          i.platforms.includes(platform) &&
          (market === 'All' || i.market === market) &&
          (cat === 'All' || i.category === cat) &&
          (q === '' || `${i.symbol} ${i.name}`.toLowerCase().includes(q.toLowerCase())),
      ),
    [platform, market, cat, q],
  )

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button type="button" className="flex items-center gap-1.5 rounded-lg text-left" aria-label="Choose instrument">
          <span className="font-display text-xl font-bold tracking-tight">{current.symbol}</span>
          <ChevronDown className="size-4 text-muted-foreground" />
        </button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[85dvh] rounded-t-2xl p-0">
        <SheetHeader className="px-4 pt-4 pb-2">
          <SheetTitle className="font-display">Choose instrument</SheetTitle>
          <SheetDescription>{platform} · {list.length} instruments</SheetDescription>
        </SheetHeader>
        <div className="space-y-2 px-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search EUR/USD, Gold, BTC…" className="pl-9" aria-label="Search instruments" />
          </div>
          <Chips options={['All', 'OTC', 'Real'] as const} value={market} onChange={setMarket} />
          <Chips options={['All', ...CATEGORIES] as const} value={cat} onChange={setCat} />
        </div>
        <ul className="mt-2 overflow-y-auto px-2 pb-6">
          {list.map((i) => {
            const open = isMarketOpen(i)
            return (
              <li key={i.id}>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(i)
                    setOpen(false)
                  }}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-muted motion-reduce:transition-none',
                    i.id === current.id && 'bg-accent',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{i.symbol}</div>
                    <div className="truncate text-xs text-muted-foreground">{i.name} · {i.category}</div>
                  </div>
                  <MarketBadge inst={i} />
                  {!open && <span className="text-[10px] font-semibold uppercase text-muted-foreground">Closed</span>}
                </button>
              </li>
            )
          })}
          {list.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted-foreground">No instruments match your filters.</li>}
        </ul>
      </SheetContent>
    </Sheet>
  )
}

export function MarketBadge({ inst }: { inst: Instrument }) {
  return (
    <span
      className={cn(
        'rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider',
        inst.market === 'OTC' ? 'bg-chart-3/15 text-chart-3' : 'bg-chart-2/15 text-chart-2',
      )}
    >
      {inst.market}
    </span>
  )
}

export function Chips<T extends string>({ options, value, onChange }: { options: readonly T[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1" role="radiogroup">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          onClick={() => onChange(o)}
          className={cn(
            'shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors motion-reduce:transition-none',
            value === o ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:text-foreground',
          )}
        >
          {o}
        </button>
      ))}
    </div>
  )
}
