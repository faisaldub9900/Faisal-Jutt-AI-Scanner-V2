import { useEffect } from 'react'
import { Link } from '@tanstack/react-router'
import { History, LineChart, Moon, Settings2, Sun, Wallet, LayoutGrid, ScanSearch } from 'lucide-react'
import { Wordmark } from './logo'
import { useSettlement } from '@/lib/trading/feed'
import { updateSettings, useAppState, useSettings } from '@/lib/trading/store'

const NAV = [
  { to: '/', label: 'Signals', icon: LineChart },
  { to: '/markets', label: 'Markets', icon: LayoutGrid },
  { to: '/scanner', label: 'SMC / AI', icon: ScanSearch },
  { to: '/history', label: 'History', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings2 },
] as const

export function AppShell({ children }: { children: React.ReactNode }) {
  useSettlement()
  useEffect(() => {
    if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  }, [])
  const settings = useSettings()
  const balance = useAppState((s) => s.balance)
  const hydratedTheme = settings.theme

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', hydratedTheme === 'dark')
    root.style.colorScheme = hydratedTheme
    try {
      window.localStorage.setItem('fjj-theme', hydratedTheme)
    } catch {
      /* ignore */
    }
  }, [hydratedTheme])

  const nextTheme = settings.theme === 'dark' ? 'light' : 'dark'

  return (
    <div className="min-h-dvh glow-bg">
      <div className="mx-auto flex min-h-dvh max-w-[34rem] flex-col lg:max-w-5xl">
        <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur-xl">
          <div className="flex items-center gap-2 px-4 py-2.5">
            <Link to="/" className="min-w-0 flex-1 rounded-lg">
              <Wordmark />
            </Link>
            <Link
              to="/history"
              className="flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1.5 text-xs"
              aria-label={`Demo balance ${balance.toFixed(2)} dollars`}
            >
              <Wallet className="size-3.5 text-primary" />
              <span className="num font-semibold">${balance.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
              <span className="rounded bg-accent px-1 text-[9px] font-bold uppercase tracking-wider text-accent-foreground">Demo</span>
            </Link>
            <button
              type="button"
              onClick={() => updateSettings({ theme: nextTheme })}
              className="grid size-9 place-items-center rounded-full border bg-card text-muted-foreground transition-colors hover:text-foreground motion-reduce:transition-none"
              aria-label={`Switch to ${nextTheme} theme`}
            >
              {settings.theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 pb-28 pt-4">{children}</main>

        <nav
          className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/90 backdrop-blur-xl pb-safe"
          aria-label="Main"
        >
          <ul className="mx-auto grid max-w-[34rem] grid-cols-5 lg:max-w-5xl">
            {NAV.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <Link
                  to={to}
                  activeOptions={{ exact: to === '/' }}
                  className="group flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground transition-colors data-[status=active]:text-primary motion-reduce:transition-none"
                >
                  <span className="grid h-7 w-12 place-items-center rounded-full transition-colors group-data-[status=active]:bg-accent motion-reduce:transition-none">
                    <Icon className="size-[18px]" />
                  </span>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  )
}
