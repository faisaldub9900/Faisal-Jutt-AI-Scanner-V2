import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Eye, EyeOff, KeyRound, Loader2, Lock, Moon, PlugZap, RotateCcw, Sun, Trash2, MessageCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Wordmark } from '@/components/trading/logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { getInstrument } from '@/lib/trading/instruments'
import { DEFAULT_ENDPOINT, resetDemo, updateSettings, useSettings } from '@/lib/trading/store'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/settings')({
  head: () => ({ meta: [{ title: 'Settings · Faisal Jutt Jenixa AI Trading' }] }),
  component: SettingsScreen,
})

function SettingsScreen() {
  const settings = useSettings()
  const [keyDraft, setKeyDraft] = useState('')
  const [reveal, setReveal] = useState(false)
  const [endpoint, setEndpoint] = useState(settings.apiEndpoint)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [waTesting, setWaTesting] = useState(false)
  const [emaDraft, setEmaDraft] = useState('50')

  useEffect(() => setEndpoint(settings.apiEndpoint), [settings.apiEndpoint])

  const endpointValid = /^https:\/\/[^\s]+$/.test(endpoint) && endpoint.includes('{symbol}')

  const saveKey = (e: React.FormEvent) => {
    e.preventDefault()
    const k = keyDraft.trim()
    if (k.length < 8) {
      toast.error('API key looks too short')
      return
    }
    updateSettings({ apiKey: k })
    setKeyDraft('')
    setReveal(false)
    toast.success('API key saved on this device')
  }

  const test = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const res = await fetch('/api/market/candles', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ symbol: getInstrument(settings.instrumentId).feedSymbol, endpoint, apiKey: settings.apiKey || undefined }),
      })
      const body = (await res.json().catch(() => null)) as { candles?: unknown[]; error?: string } | null
      if (res.ok && body?.candles) setTestResult({ ok: true, msg: `Connected — received ${body.candles.length} one-minute candles.` })
      else setTestResult({ ok: false, msg: body?.error ?? `Request failed (${res.status})` })
    } catch {
      setTestResult({ ok: false, msg: 'Network error — check your connection.' })
    } finally {
      setTesting(false)
    }
  }

  const masked = settings.apiKey ? `••••••••${settings.apiKey.slice(-4)}` : null

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Appearance, live data connection, signal rules and demo account.</p>
      </div>

      <Section title="Appearance">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Theme">
          {(['dark', 'light'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={settings.theme === t}
              onClick={() => updateSettings({ theme: t })}
              className={cn(
                'flex items-center justify-center gap-2 rounded-xl border py-3 text-sm font-semibold capitalize transition-colors motion-reduce:transition-none',
                settings.theme === t ? 'border-primary bg-accent text-accent-foreground' : 'text-muted-foreground',
              )}
            >
              {t === 'dark' ? <Moon className="size-4" /> : <Sun className="size-4" />} {t}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Live market data" icon={<PlugZap className="size-4 text-primary" />}>
        <p className="text-xs text-muted-foreground">
          Connect your OTCcharts API to stream real candles. When the live feed is off or unavailable, the app uses its built-in simulated feed so analysis keeps working.
        </p>
        <Row label="Use OTCcharts live feed" htmlFor="live">
          <Switch id="live" checked={settings.liveEnabled} onCheckedChange={(v) => updateSettings({ liveEnabled: v })} />
        </Row>

        <form onSubmit={saveKey} className="space-y-2" autoComplete="off">
          <Label htmlFor="api-key" className="flex items-center gap-1.5">
            <KeyRound className="size-3.5" /> API key
          </Label>
          {masked && (
            <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
              <Lock className="size-3.5 text-bull" />
              <span className="num flex-1">{masked}</span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => {
                  updateSettings({ apiKey: '' })
                  toast('API key removed')
                }}
              >
                <Trash2 /> Remove
              </Button>
            </div>
          )}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Input
                id="api-key"
                type={reveal ? 'text' : 'password'}
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder={masked ? 'Enter a new key to replace' : 'Paste your OTCcharts API key'}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                className="pr-10 num"
              />
              <button
                type="button"
                onClick={() => setReveal((r) => !r)}
                className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded text-muted-foreground"
                aria-label={reveal ? 'Hide API key' : 'Show API key'}
              >
                {reveal ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            <Button type="submit" disabled={keyDraft.trim().length === 0}>
              Save
            </Button>
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            The key is stored only on this device, is never shown in full again, and is sent over HTTPS only to this app's own server, which forwards it to OTCcharts. It is never written to logs or shared with brokers.
          </p>
        </form>

        <div className="space-y-2">
          <Label htmlFor="endpoint">Candles endpoint</Label>
          <Input
            id="endpoint"
            value={endpoint}
            onChange={(e) => setEndpoint(e.target.value)}
            onBlur={() => endpointValid && updateSettings({ apiEndpoint: endpoint.trim() })}
            className="num text-xs"
            spellCheck={false}
            aria-invalid={!endpointValid}
          />
          <p className={cn('text-[11px]', endpointValid ? 'text-muted-foreground' : 'text-destructive')}>
            {endpointValid ? 'HTTPS URL returning 1-minute OHLC candles. {symbol} is replaced with the instrument code (e.g. EURUSD_otc).' : 'Use an https:// URL that contains {symbol}.'}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={test} disabled={testing || !endpointValid}>
              {testing ? <Loader2 className="animate-spin" /> : <PlugZap />} Test connection
            </Button>
            {endpoint !== DEFAULT_ENDPOINT && (
              <Button type="button" variant="ghost" size="sm" onClick={() => updateSettings({ apiEndpoint: DEFAULT_ENDPOINT })}>
                Reset URL
              </Button>
            )}
          </div>
          {testResult && (
            <p role="status" className={cn('rounded-lg px-3 py-2 text-xs', testResult.ok ? 'bg-bull/15 text-bull' : 'bg-bear/15 text-bear')}>
              {testResult.msg}
            </p>
          )}
        </div>
      </Section>

      <Section title="WhatsApp alerts" icon={<MessageCircle className="size-4 text-bull" />}>
        <p className="text-xs text-muted-foreground">Receive confirmed BUY/SELL signal alerts on WhatsApp. Messages are sent by your server-side WhatsApp Cloud API connection; credentials are never stored in this browser.</p>
        <Row label="Enable WhatsApp alerts" description="Send an alert when a new confirmed signal is recorded" htmlFor="whatsapp-enabled">
          <Switch id="whatsapp-enabled" checked={settings.whatsappEnabled} onCheckedChange={(v) => updateSettings({ whatsappEnabled: v })} />
        </Row>
        <div className="space-y-1.5">
          <Label htmlFor="whatsapp-phone">WhatsApp number</Label>
          <Input id="whatsapp-phone" type="tel" inputMode="tel" placeholder="923001234567 (country code, no +)" value={settings.whatsappPhone} onChange={(e) => updateSettings({ whatsappPhone: e.target.value.replace(/[^0-9]/g, '').slice(0, 15) })} className="num" />
          <p className="text-[11px] text-muted-foreground">Enter your number with country code, e.g. 92 followed by your mobile number.</p>
        </div>
        <Button type="button" variant="outline" className="w-full" disabled={waTesting || !/^\d{10,15}$/.test(settings.whatsappPhone)} onClick={async () => {
          setWaTesting(true)
          try {
            const res = await fetch('/api/alerts/whatsapp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ to: settings.whatsappPhone, direction: 'BUY', symbol: 'TEST', confidence: 85, entryPrice: '—', timeframe: 'M1 chart / 5m expiry', test: true }) })
            const body = await res.json().catch(() => null) as { error?: string; sent?: boolean } | null
            if (res.ok && body?.sent) toast.success('WhatsApp test alert sent')
            else toast.error(body?.error ?? `WhatsApp test failed (${res.status})`)
          } catch { toast.error('Network error while sending WhatsApp test') }
          finally { setWaTesting(false) }
        }}>
          {waTesting ? <Loader2 className="animate-spin" /> : <MessageCircle />} Send test alert
        </Button>
        <p className="rounded-lg bg-muted p-3 text-[11px] leading-relaxed text-muted-foreground">Netlify environment variables required: WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_TEMPLATE_NAME and WHATSAPP_ALLOWED_RECIPIENT in Netlify. The recipient must match the number entered above. Use an approved Meta template with six body placeholders. Configure these before alerts can be delivered.</p>
      </Section>

      <Section title="Signal rules">
        <Row label="Auto-record confirmed signals" description="Log BUY/SELL setups to History when a candle closes" htmlFor="auto">
          <Switch id="auto" checked={settings.autoRecord} onCheckedChange={(v) => updateSettings({ autoRecord: v })} />
        </Row>
        <Row label="Show EMA 200 on chart" htmlFor="ema200">
          <Switch id="ema200" checked={settings.showEma200} onCheckedChange={(v) => updateSettings({ showEma200: v })} />
        </Row>
        <Row label="Show SMC zones on main chart" description="Overlay detected liquidity and order-block areas" htmlFor="smc-chart">
          <Switch id="smc-chart" checked={settings.showSmcOnChart} onCheckedChange={(v) => updateSettings({ showSmcOnChart: v })} />
        </Row>
        <div className="space-y-2">
          <Label>Custom EMA periods</Label>
          <div className="space-y-2">{settings.emaPeriods.map(period => <div key={period} className="flex items-center gap-3 rounded-xl border p-2.5"><span className="min-w-16 text-sm font-semibold">EMA {period}</span><label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">Line color <input aria-label={`EMA ${period} color`} type="color" value={settings.emaColors?.[String(period)] ?? '#e879f9'} onChange={e => updateSettings({ emaColors: { ...(settings.emaColors ?? {}), [String(period)]: e.target.value } })} className="h-9 w-12 cursor-pointer rounded border bg-transparent p-0.5" /></label><button type="button" aria-label={`Remove EMA ${period}`} className="rounded-lg px-2 py-1 font-bold text-destructive" onClick={() => { const next = settings.emaPeriods.filter(p => p !== period); updateSettings({ emaPeriods: next }) }}>Delete</button></div>)}</div>
          <div className="flex gap-2">
            <Input aria-label="New EMA period" type="number" min="1" max="500" value={emaDraft} onChange={e => setEmaDraft(e.target.value)} className="num" />
            <Button type="button" variant="outline" onClick={() => { const n = Number(emaDraft); if (Number.isInteger(n) && n > 0 && n <= 500 && !settings.emaPeriods.includes(n)) { updateSettings({ emaPeriods: [...settings.emaPeriods, n].sort((a,b)=>a-b), emaColors: { ...(settings.emaColors ?? {}), [String(n)]: '#e879f9' } }); setEmaDraft('') } }}>Add EMA</Button>
          </div>
          <p className="text-[11px] text-muted-foreground">Add or remove EMA periods and choose an individual color for every line. Settings are saved on this device.</p>
        </div>
        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="minconf">Minimum confidence</Label>
            <span className="num text-sm font-semibold text-primary">{settings.minConfidence}%</span>
          </div>
          <input
            id="minconf"
            type="range"
            min={65}
            max={95}
            step={5}
            value={settings.minConfidence}
            onChange={(e) => updateSettings({ minConfidence: Number(e.target.value) })}
            className="mt-2 w-full accent-[var(--primary)]"
          />
          <p className="text-[11px] text-muted-foreground">Higher values give fewer, more selective signals.</p>
        </div>
        <div className="rounded-xl bg-muted p-3 text-[11px] leading-relaxed text-muted-foreground">
          <b className="text-foreground">How signals work:</b> on the 1-minute chart, a BUY needs EMA 9 above EMA 21, price above EMA 200, a positive MACD histogram, RSI 14 not overbought, and either a strong bullish candle or three-candle confirmation. SELL is the mirror image. Each signal is checked 5 minutes after entry.
        </div>
      </Section>

      <Section title="Demo account">
        <p className="text-xs text-muted-foreground">Demo mode uses virtual funds only. This app never places real-money trades or connects to a broker account.</p>
        <Button
          variant="outline"
          onClick={() => {
            resetDemo()
            toast.success('Demo balance reset to $10,000')
          }}
        >
          <RotateCcw /> Reset demo balance
        </Button>
      </Section>

      <Section title="About">
        <Wordmark />
        <p className="text-xs leading-relaxed text-muted-foreground">
          Faisal Jutt Jenixa AI Trading is an analysis tool for IQ Option, Quotex and Pocket Option instruments. Signals are probabilistic technical analysis — they can and do lose, past accuracy does not predict future results, and no profit is guaranteed. Only trade money you can afford to lose.
        </p>
      </Section>
    </div>
  )
}

function Section({ title, icon, children }: { title: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4">
      <h2 className="flex items-center gap-1.5 font-display text-base font-bold">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  )
}

function Row({ label, description, htmlFor, children }: { label: string; description?: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <Label htmlFor={htmlFor}>{label}</Label>
        {description && <p className="mt-0.5 text-[11px] text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  )
}
