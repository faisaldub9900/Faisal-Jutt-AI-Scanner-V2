import type { Outcome } from '@/lib/trading/store'
import { cn } from '@/lib/utils'

const LABEL: Record<Outcome, string> = { pending: 'Pending', win: 'Win', loss: 'Loss', draw: 'Draw', void: 'Void' }

export function StatusPill({ status, countdown }: { status: Outcome; countdown?: string }) {
  return (
    <span
      className={cn(
        'num inline-flex min-w-14 justify-center rounded-full px-2 py-0.5 text-[11px] font-semibold',
        status === 'win' && 'bg-bull/15 text-bull',
        status === 'loss' && 'bg-bear/15 text-bear',
        (status === 'draw' || status === 'void') && 'bg-muted text-muted-foreground',
        status === 'pending' && 'bg-accent text-accent-foreground',
      )}
    >
      {status === 'pending' && countdown ? countdown : LABEL[status]}
    </span>
  )
}
