import { ArrowDownRight, ArrowUpRight, Check, Hourglass, Minus, X } from 'lucide-react'
import type { Analysis } from '@/lib/trading/signals'
import { cn } from '@/lib/utils'
import { fmtCountdown } from './use-now'

interface Props {
  analysis: Analysis | null
  nextCandleIn: number
  marketOpen: boolean
  minConfidence: number
}

export function SignalCard({ analysis, nextCandleIn, marketOpen, minConfidence }: Props) {
  const dir = analysis?.direction ?? 'WAIT'
  const gated = analysis && dir !== 'WAIT' && analysis.confidence < minConfidence
  const shown = !marketOpen || gated ? 'WAIT' : dir
  const tone = shown === 'BUY' ? 'bull' : shown === 'SELL' ? 'bear' : 'muted'

  return (
    <section className="overflow-hidden rounded-2xl border bg-card" aria-labelledby="signal-heading">
      <div
        className={cn(
          'relative p-4',
          tone === 'bull' && 'bg-gradient-to-br from-bull/20 to-transparent',
          tone === 'bear' && 'bg-gradient-to-br from-bear/20 to-transparent',
        )}
      >
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          <span id="signal-heading">AI signal · M1 chart → 5 min trade</span>
          <span className="num normal-case tracking-normal">Next candle {fmtCountdown(nextCandleIn)}</span>
        </div>
        <div className="mt-3 flex items-center gap-4">
          <div
            className={cn(
              'grid size-16 shrink-0 place-items-center rounded-2xl',
              tone === 'bull' && 'bg-bull text-white',
              tone === 'bear' && 'bg-bear text-white',
              tone === 'muted' && 'bg-muted text-muted-foreground',
            )}
          >
            {shown === 'BUY' ? <ArrowUpRight className="size-8" /> : shown === 'SELL' ? <ArrowDownRight className="size-8" /> : <Hourglass className="size-7" />}
          </div>
          <div className="min-w-0 flex-1">
            <div
              className={cn(
                'font-display text-3xl font-extrabold tracking-tight',
                tone === 'bull' && 'text-bull',
                tone === 'bear' && 'text-bear',
              )}
            >
              {shown === 'BUY' ? 'BUY / CALL' : shown === 'SELL' ? 'SELL / PUT' : 'WAIT'}
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {!marketOpen
                ? 'Real market is closed. Switch to an OTC instrument to keep analysing.'
                : !analysis
                  ? 'Loading candles…'
                  : gated
                    ? `Confidence ${analysis.confidence}% is below your ${minConfidence}% threshold.`
                    : analysis.reason}
            </p>
          </div>
          {analysis && <ConfidenceRing value={marketOpen ? analysis.confidence : 0} tone={tone} />}
        </div>
      </div>

      {analysis && (
        <ul className="divide-y border-t">
          {analysis.checks.map((c) => {
            const agree = dir !== 'WAIT' && c.bias === (dir === 'BUY' ? 1 : -1)
            return (
              <li key={c.key} className="flex items-center gap-3 px-4 py-2.5">
                <span
                  className={cn(
                    'grid size-6 shrink-0 place-items-center rounded-full',
                    c.bias === 1 && 'bg-bull/15 text-bull',
                    c.bias === -1 && 'bg-bear/15 text-bear',
                    c.bias === 0 && 'bg-muted text-muted-foreground',
                  )}
                  aria-hidden="true"
                >
                  {c.bias === 0 ? <Minus className="size-3.5" /> : agree || dir === 'WAIT' ? <Check className="size-3.5" /> : <X className="size-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">{c.label}</div>
                  <div className="truncate text-xs text-muted-foreground">{c.detail}</div>
                </div>
                <span
                  className={cn(
                    'text-[10px] font-bold uppercase tracking-wider',
                    c.bias === 1 ? 'text-bull' : c.bias === -1 ? 'text-bear' : 'text-muted-foreground',
                  )}
                >
                  {c.bias === 1 ? 'Bullish' : c.bias === -1 ? 'Bearish' : 'Neutral'}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function ConfidenceRing({ value, tone }: { value: number; tone: string }) {
  const r = 22
  const c = 2 * Math.PI * r
  return (
    <div className="relative size-14 shrink-0" role="img" aria-label={`Confidence ${value} percent`}>
      <svg viewBox="0 0 56 56" className="size-14 -rotate-90">
        <circle cx="28" cy="28" r={r} fill="none" stroke="var(--muted)" strokeWidth="5" />
        <circle
          cx="28"
          cy="28"
          r={r}
          fill="none"
          stroke={tone === 'bull' ? 'var(--bull)' : tone === 'bear' ? 'var(--bear)' : 'var(--muted-foreground)'}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={`${(value / 100) * c} ${c}`}
          className="transition-[stroke-dasharray] duration-500 motion-reduce:transition-none"
        />
      </svg>
      <span className="num absolute inset-0 grid place-items-center text-xs font-semibold">{value}%</span>
    </div>
  )
}
