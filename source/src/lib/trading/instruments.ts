export type Platform = 'IQ Option' | 'Quotex' | 'Pocket Option'
export type Category = 'Currencies' | 'Commodities' | 'Indices' | 'Crypto'
export type MarketType = 'OTC' | 'Real'

export interface Instrument {
  id: string
  symbol: string
  name: string
  category: Category
  market: MarketType
  platforms: Platform[]
  basePrice: number
  /** Typical per-minute volatility as a fraction of price */
  vol: number
  digits: number
  /** Symbol sent to the live data provider */
  feedSymbol: string
}

export const PLATFORMS: Platform[] = ['IQ Option', 'Quotex', 'Pocket Option']
export const CATEGORIES: Category[] = ['Currencies', 'Commodities', 'Indices', 'Crypto']

const ALL: Platform[] = ['IQ Option', 'Quotex', 'Pocket Option']

type Seed = Omit<Instrument, 'id' | 'market' | 'symbol' | 'feedSymbol'> & {
  base: string
  otc?: Platform[]
  real?: Platform[]
}

const SEEDS: Seed[] = [
  { base: 'EUR/USD', name: 'Euro / US Dollar', category: 'Currencies', basePrice: 1.0842, vol: 0.00018, digits: 5, platforms: ALL },
  { base: 'GBP/USD', name: 'British Pound / US Dollar', category: 'Currencies', basePrice: 1.2675, vol: 0.0002, digits: 5, platforms: ALL },
  { base: 'USD/JPY', name: 'US Dollar / Japanese Yen', category: 'Currencies', basePrice: 151.42, vol: 0.0002, digits: 3, platforms: ALL },
  { base: 'AUD/USD', name: 'Australian Dollar / US Dollar', category: 'Currencies', basePrice: 0.6578, vol: 0.00022, digits: 5, platforms: ALL },
  { base: 'USD/CAD', name: 'US Dollar / Canadian Dollar', category: 'Currencies', basePrice: 1.3612, vol: 0.00017, digits: 5, platforms: ALL },
  { base: 'EUR/JPY', name: 'Euro / Japanese Yen', category: 'Currencies', basePrice: 164.18, vol: 0.00022, digits: 3, platforms: ALL },
  { base: 'GBP/JPY', name: 'British Pound / Japanese Yen', category: 'Currencies', basePrice: 191.9, vol: 0.00026, digits: 3, platforms: ALL },
  { base: 'USD/CHF', name: 'US Dollar / Swiss Franc', category: 'Currencies', basePrice: 0.8834, vol: 0.00018, digits: 5, platforms: ALL },
  { base: 'NZD/USD', name: 'New Zealand Dollar / US Dollar', category: 'Currencies', basePrice: 0.6043, vol: 0.00023, digits: 5, platforms: ['Quotex', 'Pocket Option'] },
  { base: 'USD/INR', name: 'US Dollar / Indian Rupee', category: 'Currencies', basePrice: 83.31, vol: 0.00012, digits: 3, platforms: ['Quotex'], real: [] },
  { base: 'USD/PKR', name: 'US Dollar / Pakistani Rupee', category: 'Currencies', basePrice: 278.4, vol: 0.00012, digits: 3, platforms: ['Quotex', 'Pocket Option'], real: [] },
  { base: 'XAU/USD', name: 'Gold', category: 'Commodities', basePrice: 2338.5, vol: 0.00035, digits: 2, platforms: ALL },
  { base: 'XAG/USD', name: 'Silver', category: 'Commodities', basePrice: 27.62, vol: 0.0005, digits: 3, platforms: ALL },
  { base: 'UKOIL', name: 'Brent Crude Oil', category: 'Commodities', basePrice: 83.15, vol: 0.0006, digits: 2, platforms: ALL },
  { base: 'USOIL', name: 'WTI Crude Oil', category: 'Commodities', basePrice: 78.9, vol: 0.0006, digits: 2, platforms: ['IQ Option', 'Pocket Option'] },
  { base: 'NATGAS', name: 'Natural Gas', category: 'Commodities', basePrice: 2.184, vol: 0.0011, digits: 3, platforms: ['Pocket Option', 'Quotex'], otc: [] },
  { base: 'US100', name: 'Nasdaq 100', category: 'Indices', basePrice: 18210, vol: 0.0004, digits: 1, platforms: ALL },
  { base: 'US500', name: 'S&P 500', category: 'Indices', basePrice: 5215, vol: 0.00032, digits: 1, platforms: ALL },
  { base: 'US30', name: 'Dow Jones 30', category: 'Indices', basePrice: 39120, vol: 0.0003, digits: 0, platforms: ALL },
  { base: 'GER40', name: 'DAX 40', category: 'Indices', basePrice: 18080, vol: 0.00034, digits: 1, platforms: ['IQ Option', 'Pocket Option'] },
  { base: 'JP225', name: 'Nikkei 225', category: 'Indices', basePrice: 39400, vol: 0.0004, digits: 0, platforms: ['IQ Option', 'Quotex'] },
  { base: 'BTC/USD', name: 'Bitcoin', category: 'Crypto', basePrice: 67250, vol: 0.0012, digits: 1, platforms: ALL },
  { base: 'ETH/USD', name: 'Ethereum', category: 'Crypto', basePrice: 3480, vol: 0.0014, digits: 2, platforms: ALL },
  { base: 'SOL/USD', name: 'Solana', category: 'Crypto', basePrice: 152.3, vol: 0.002, digits: 2, platforms: ALL },
  { base: 'BNB/USD', name: 'BNB', category: 'Crypto', basePrice: 592.4, vol: 0.0013, digits: 2, platforms: ['Quotex', 'Pocket Option'] },
  { base: 'XRP/USD', name: 'XRP', category: 'Crypto', basePrice: 0.5234, vol: 0.0018, digits: 4, platforms: ALL },
  { base: 'DOGE/USD', name: 'Dogecoin', category: 'Crypto', basePrice: 0.1582, vol: 0.0024, digits: 5, platforms: ['IQ Option', 'Pocket Option'] },
]

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

export const INSTRUMENTS: Instrument[] = SEEDS.flatMap((s) => {
  const { base, otc, real, ...rest } = s
  const out: Instrument[] = []
  const realPlatforms = real ?? s.platforms
  const otcPlatforms = otc ?? s.platforms
  // Crypto trades 24/7 so it is only listed once, as a real market
  if (s.category === 'Crypto') {
    out.push({ ...rest, id: slug(base), symbol: base, market: 'Real', platforms: s.platforms, feedSymbol: base.replace('/', '') })
    return out
  }
  if (realPlatforms.length) {
    out.push({ ...rest, id: slug(base), symbol: base, market: 'Real', platforms: realPlatforms, feedSymbol: base.replace('/', '') })
  }
  if (otcPlatforms.length) {
    out.push({
      ...rest,
      id: `${slug(base)}-otc`,
      symbol: `${base} OTC`,
      market: 'OTC',
      platforms: otcPlatforms,
      // OTC quotes are slightly offset from the real market and a little more volatile
      basePrice: rest.basePrice * 1.0007,
      vol: rest.vol * 1.25,
      feedSymbol: `${base.replace('/', '')}_otc`,
    })
  }
  return out
})

export const DEFAULT_INSTRUMENT_ID = 'eur-usd-otc'

export function getInstrument(id: string | undefined | null): Instrument {
  return INSTRUMENTS.find((i) => i.id === id) ?? INSTRUMENTS.find((i) => i.id === DEFAULT_INSTRUMENT_ID)!
}

/** Real forex, commodity and index markets close on weekends; OTC and crypto run 24/7. */
export function isMarketOpen(inst: Instrument, now = new Date()): boolean {
  if (inst.market === 'OTC' || inst.category === 'Crypto') return true
  const day = now.getUTCDay()
  const hour = now.getUTCHours()
  if (day === 6) return false
  if (day === 0) return hour >= 22
  if (day === 5) return hour < 21
  return true
}

export function formatPrice(inst: Instrument, price: number) {
  return price.toLocaleString('en-US', {
    minimumFractionDigits: inst.digits,
    maximumFractionDigits: inst.digits,
  })
}
