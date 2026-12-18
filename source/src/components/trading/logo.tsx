import { cn } from '@/lib/utils'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn('size-9', className)} aria-hidden="true">
      <defs>
        <linearGradient id="fjj-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="oklch(0.86 0.13 88)" />
          <stop offset="1" stopColor="oklch(0.64 0.16 58)" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="38" height="38" rx="11" fill="url(#fjj-g)" />
      <g stroke="oklch(0.17 0.03 265)" strokeWidth="2" strokeLinecap="round">
        <line x1="12" y1="11" x2="12" y2="27" />
        <line x1="20" y1="8" x2="20" y2="31" />
        <line x1="28" y1="13" x2="28" y2="25" />
      </g>
      <rect x="9.5" y="15" width="5" height="8" rx="1.2" fill="oklch(0.17 0.03 265)" />
      <rect x="17.5" y="12" width="5" height="13" rx="1.2" fill="oklch(0.17 0.03 265)" />
      <rect x="25.5" y="16" width="5" height="6" rx="1.2" fill="oklch(0.17 0.03 265)" />
      <path d="M7 31 L15 24 L22 27 L33 15" stroke="oklch(0.98 0.02 90)" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <LogoMark />
      <div className="leading-tight min-w-0">
        <div className="font-display font-bold text-[15px] tracking-tight truncate">
          Faisal Jutt <span className="text-primary">Jenixa AI</span>
        </div>
        {!compact && <div className="text-[10.5px] uppercase tracking-[0.16em] text-muted-foreground">AI Trading Analysis</div>}
      </div>
    </div>
  )
}
