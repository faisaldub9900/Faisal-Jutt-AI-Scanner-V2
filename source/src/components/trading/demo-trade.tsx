import { useMemo, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import type { Instrument } from '@/lib/trading/instruments'
import { formatPrice } from '@/lib/trading/instruments'
import { EXPIRY_MS, placeDemoTrade, useAppState, type FeedSource } from '@/lib/trading/store'
import { cn } from '@/lib/utils'
import { fmtCountdown } from './use-now'

const AMOUNTS = [10, 25, 50, 100, 250]
const PAYOUT = 0.85

interface Props {
  inst: Instrument
  price: number
  source: FeedSource
  disabled: boolean
  now: number
}

export function DemoTradePanel({ inst, price, source, disabled, now }: Props) {
  const [amount, setAmount] = useState(25)
  const balance = useAppState((s) => s.balance)
  const trades = useAppState((s) => s.trades)
  const open = useMemo(() => trades.filter((t) => t.status === 'pending' && t.instrumentId === inst.id), [trades, inst.id])

  const place = (direction: 'BUY' | 'SELL') => {
    const t = Date.now()
    const ok = placeDemoTrade({
      instrumentId: inst.id,
      symbol: inst.symbol,
      direction,
      amount,
      payout: PAYOUT,
      entryTime: t,
      entryPrice: price,
      expiryTime: t + EXPIRY_MS,
      source,
    })
    if (ok) toast.success(`Demo ${direction === 'BUY' ? 'CALL' : 'PUT'} $${amount} on ${inst.symbol}`, { description: `Entry ${formatPrice(inst, price)} · expires in 5:00` })
    else toast.error('Not enough demo balance', { description: 'Reset the demo account in Settings.' })
  }

  return (
    <section className="rounded-2xl border bg-card p-4" aria-labelledby="demo-heading">
      <div className="flex items-center justify-between">
        <h2 id="demo-heading" className="flex items-center gap-1.5 font-display text-base font-bold">
          <ShieldCheck className="size-4 text-primary" /> Demo trade
        </h2>
        <span className="text-xs text-muted-foreground">
          Payout {Math.round(PAYOUT * 100)}% · Expiry 5 min
        </span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Virtual money only — practise the signal with no real-money risk. No broker account is connected.</p>

      <div className="mt-3 flex gap-1.5" role="radiogroup" aria-label="Trade amount">
        {AMOUNTS.map((a) => (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={amount === a}
            onClick={() => setAmount(a)}
            className={cn(
              'num flex-1 rounded-lg border py-2 text-sm font-semibold transition-colors motion-reduce:transition-none',
              amount === a ? 'border-primary bg-accent text-accent-foreground' : 'text-muted-foreground',
            )}
          >
            ${a}
          </button>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={disabled || amount > balance}
          onClick={() => place('BUY')}
          className="flex h-14 items-center justify-center gap-2 rounded-xl bg-bull font-display text-lg font-bold text-white shadow-lg shadow-bull/25 transition active:scale-[0.98] disabled:opacity-40 motion-reduce:transition-none"
        >
          <ArrowUpRight className="size-5" /> CALL
        </button>
        <button
          type="button"
          disabled={disabled || amount > balance}
          onClick={() => place('SELL')}
          className="flex h-14 items-center justify-center gap-2 rounded-xl bg-bear font-display text-lg font-bold text-white shadow-lg shadow-bear/25 transition active:scale-[0.98] disabled:opacity-40 motion-reduce:transition-none"
        >
          <ArrowDownRight className="size-5" /> PUT
        </button>
      </div>

      {open.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {open.map((t) => {
            const winning = t.direction === 'BUY' ? price > t.entryPrice : price < t.entryPrice
            return (
              <li key={t.id} className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-xs">
                <span className={cn('font-bold', t.direction === 'BUY' ? 'text-bull' : 'text-bear')}>{t.direction === 'BUY' ? 'CALL' : 'PUT'}</span>
                <span className="num">${t.amount}</span>
                <span className="num text-muted-foreground">@ {formatPrice(inst, t.entryPrice)}</span>
                <span className={cn('ml-auto font-semibold', winning ? 'text-bull' : 'text-bear')}>{winning ? 'In profit' : 'Out of money'}</span>
                <span className="num w-10 text-right">{fmtCountdown(t.expiryTime - now)}</span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
