import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

const input = z.object({ imageDataUrl: z.string().max(11_500_000), mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']) })

export const Route = createFileRoute('/api/screenshot/scan')({
  server: { handlers: { POST: async ({ request }) => {
    let body: unknown
    try { body = await request.json() } catch { return Response.json({ error: 'Invalid screenshot request.' }, { status: 400 }) }
    const parsed = input.safeParse(body)
    if (!parsed.success || !parsed.data.imageDataUrl.startsWith(`data:${parsed.data.mimeType};base64,`)) return Response.json({ error: 'Invalid image format or image too large.' }, { status: 400 })
    const endpoint = process.env.SCREENSHOT_AI_ENDPOINT
    const key = process.env.SCREENSHOT_AI_API_KEY
    if (!endpoint || !key) return Response.json({ error: 'Screenshot AI is not connected yet. Add SCREENSHOT_AI_ENDPOINT and SCREENSHOT_AI_API_KEY in Netlify environment variables.' }, { status: 503 })
    let url: URL
    try { url = new URL(endpoint) } catch { return Response.json({ error: 'Screenshot AI endpoint is invalid.' }, { status: 500 }) }
    if (url.protocol !== 'https:' || !url.hostname.includes('.')) return Response.json({ error: 'Screenshot AI endpoint must be a public HTTPS URL.' }, { status: 400 })
    try {
      const upstream = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify({ ...parsed.data, prompt: 'Analyze this trading chart screenshot. Return JSON only: direction (BUY, SELL, WAIT), confidence (0-100), explanation. Do not guarantee results. If chart is unclear return WAIT.' }), redirect: 'error', signal: AbortSignal.timeout(20000) })
      if (!upstream.ok) return Response.json({ error: `Vision provider returned HTTP ${upstream.status}.` }, { status: 502 })
      const result = await upstream.json() as { direction?: string; confidence?: number; explanation?: string }
      if (!['BUY', 'SELL', 'WAIT'].includes(result.direction ?? '') || typeof result.confidence !== 'number' || typeof result.explanation !== 'string') return Response.json({ error: 'Vision provider response must include direction, confidence and explanation.' }, { status: 502 })
      return Response.json({ direction: result.direction, confidence: Math.max(0, Math.min(100, result.confidence)), explanation: result.explanation.slice(0, 1200) }, { headers: { 'cache-control': 'no-store' } })
    } catch { return Response.json({ error: 'Could not reach the screenshot AI provider.' }, { status: 504 }) }
  } } },
})
