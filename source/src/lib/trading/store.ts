import { useSyncExternalStore } from 'react'
import { DEFAULT_INSTRUMENT_ID, PLATFORMS, type Platform } from './instruments'

export type ThemeMode = 'dark' | 'light'
export type Outcome = 'pending' | 'win' | 'loss' | 'draw' | 'void'
export type FeedSource = 'sim' | 'live'

export interface Settings {
  theme: ThemeMode
  platform: Platform
  instrumentId: string
  liveEnabled: boolean
  apiKey: string
  apiEndpoint: string
  autoRecord: boolean
  minConfidence: number
  showEma200: boolean
  emaPeriods: number[]
  emaColors: Record<string, string>
  chartTimeframe: string
  showSmcOnChart: boolean
  whatsappEnabled: boolean
  whatsappPhone: string
  onboarded: boolean
}

export interface SignalRecord {
  id: string
  instrumentId: string
  symbol: string
  platform: Platform
  direction: 'BUY' | 'SELL'
  confidence: number
  entryTime: number
  entryPrice: number
  expiryTime: number
  exitPrice?: number
  status: Outcome
  source: FeedSource
  auto: boolean
}

export interface DemoTrade {
  id: string
  instrumentId: string
  symbol: string
  direction: 'BUY' | 'SELL'
  amount: number
  payout: number
  entryTime: number
  entryPrice: number
  expiryTime: number
  exitPrice?: number
  status: Outcome
  profit?: number
  source: FeedSource
}

export interface AppState {
  settings: Settings
  signals: SignalRecord[]
  trades: DemoTrade[]
  balance: number
}

export const DEMO_START_BALANCE = 10_000
export const EXPIRY_MS = 5 * 60_000

export const DEFAULT_ENDPOINT = 'https://api.otccharts.com/v1/candles?symbol={symbol}&interval=1m&limit=300'

const DEFAULT_STATE: AppState = {
  settings: {
    theme: 'dark',
    platform: PLATFORMS[0],
    instrumentId: DEFAULT_INSTRUMENT_ID,
    liveEnabled: false,
    apiKey: '',
    apiEndpoint: DEFAULT_ENDPOINT,
    autoRecord: true,
    minConfidence: 65,
    showEma200: true,
    emaPeriods: [9, 21, 200],
    emaColors: { '9': '#22c55e', '21': '#f59e0b', '50': '#3b82f6', '100': '#a855f7', '200': '#ef4444' },
    chartTimeframe: '1m',
    showSmcOnChart: true,
    whatsappEnabled: false,
    whatsappPhone: '',
    onboarded: false,
  },
  signals: [],
  trades: [],
  balance: DEMO_START_BALANCE,
}

const KEY = 'fjj-ai-trading:v1'
let state: AppState = DEFAULT_STATE
let hydrated = false
const listeners = new Set<() => void>()

function hydrate() {
  if (hydrated || typeof window === 'undefined') return
  hydrated = true
  try {
    const raw = window.localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>
      state = {
        ...DEFAULT_STATE,
        ...parsed,
        settings: { ...DEFAULT_STATE.settings, ...(parsed.settings ?? {}) },
      }
    }
  } catch {
    state = DEFAULT_STATE
  }
}

function persist() {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    /* storage full or disabled */
  }
}

export function getState() {
  hydrate()
  return state
}

export function setState(updater: (s: AppState) => AppState) {
  hydrate()
  state = updater(state)
  persist()
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  if (!hydrated) {
    hydrate()
    queueMicrotask(() => listeners.forEach((fn) => fn()))
  }
  return () => listeners.delete(l)
}

export function useAppState<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(getState()),
    () => selector(DEFAULT_STATE),
  )
}

export function useSettings() {
  return useAppState((s) => s.settings)
}

export function updateSettings(patch: Partial<Settings>) {
  setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }))
}

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

export function addSignal(rec: Omit<SignalRecord, 'id' | 'status'>) {
  const exists = getState().signals.some(
    (r) => r.instrumentId === rec.instrumentId && r.entryTime === rec.entryTime,
  )
  if (exists) return false
  setState((s) => ({ ...s, signals: [{ ...rec, id: uid(), status: 'pending' as const }, ...s.signals].slice(0, 500) }))
  return true
}

export function placeDemoTrade(t: Omit<DemoTrade, 'id' | 'status'>) {
  if (t.amount <= 0 || t.amount > getState().balance) return false
  setState((s) => ({
    ...s,
    balance: +(s.balance - t.amount).toFixed(2),
    trades: [{ ...t, id: uid(), status: 'pending' as const }, ...s.trades].slice(0, 300),
  }))
  return true
}

export function outcomeFor(direction: 'BUY' | 'SELL', entry: number, exit: number): Outcome {
  if (exit === entry) return 'draw'
  return (exit > entry) === (direction === 'BUY') ? 'win' : 'loss'
}

export function clearSignals() {
  setState((s) => ({ ...s, signals: [] }))
}

export function resetDemo() {
  setState((s) => ({ ...s, trades: [], balance: DEMO_START_BALANCE }))
}

export interface Stats {
  total: number
  resolved: number
  wins: number
  losses: number
  draws: number
  pending: number
  accuracy: number | null
}

export function computeStats(list: { status: Outcome }[]): Stats {
  const wins = list.filter((r) => r.status === 'win').length
  const losses = list.filter((r) => r.status === 'loss').length
  const draws = list.filter((r) => r.status === 'draw').length
  const pending = list.filter((r) => r.status === 'pending').length
  const decided = wins + losses
  return {
    total: list.length,
    resolved: wins + losses + draws,
    wins,
    losses,
    draws,
    pending,
    accuracy: decided ? Math.round((wins / decided) * 1000) / 10 : null,
  }
}
