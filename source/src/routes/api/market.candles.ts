import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { parseCandlePayload } from '@/lib/trading/market'

const input = z.object({
  symbol: z.string().regex(/^[A-Za-z0-9_.-]{2,24}$/),
  endpoint: z.string().url().max(500),
  apiKey: z.string().min(8).max(256).optional(),
})

function isAllowedHost(url: URL) {
  if (url.protocol !== 'https:') return false
  const host = url.hostname.toLowerCase()
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false
  // Reject IP literals so the proxy cannot be pointed at private networks
  if (/^[\d.]+$/.test(host) || host.includes(':') || host.startsWith('[')) return false
  return host.includes('.')
}

export const Route = createFileRoute('/api/market/candles')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown
        try {
          body = await request.json()
        } catch {
          return Response.json({ error: 'Invalid JSON' }, { status: 400 })
        }
        const parsed = input.safeParse(body)
        if (!parsed.success) return Response.json({ error: 'Invalid symbol, endpoint or API key' }, { status: 400 })

        const { symbol, endpoint, apiKey: userKey } = parsed.data
        const apiKey = userKey ?? process.env.OTCCHARTS_API_KEY
        if (!apiKey) return Response.json({ error: 'No OTCcharts API key configured' }, { status: 401 })

        let target: URL
        try {
          target = new URL(endpoint.replaceAll('{symbol}', encodeURIComponent(symbol)))
        } catch {
          return Response.json({ error: 'Invalid endpoint URL' }, { status: 400 })
        }
        if (!isAllowedHost(target)) return Response.json({ error: 'Endpoint must be a public HTTPS URL' }, { status: 400 })

        try {
          const upstream = await fetch(target, {
            headers: {
              accept: 'application/json',
              authorization: `Bearer ${apiKey}`,
              'x-api-key': apiKey,
            },
            redirect: 'error',
            signal: AbortSignal.timeout(8000),
          })
          if (!upstream.ok) {
            const msg = upstream.status === 401 || upstream.status === 403 ? 'API key was rejected' : `Provider returned ${upstream.status}`
            return Response.json({ error: msg }, { status: 502 })
          }
          const candles = parseCandlePayload(await upstream.json())
          if (!candles) return Response.json({ error: 'Provider response had no usable 1-minute candles' }, { status: 502 })
          return Response.json(
            { candles: candles.slice(-320) },
            { headers: { 'cache-control': 'no-store' } },
          )
        } catch {
          return Response.json({ error: 'Could not reach the live data provider' }, { status: 504 })
        }
      },
    },
  },
})
