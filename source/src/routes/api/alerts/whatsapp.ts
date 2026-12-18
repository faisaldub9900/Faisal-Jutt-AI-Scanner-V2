import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

const input = z.object({
  to: z.string().regex(/^\d{10,15}$/),
  direction: z.enum(['BUY', 'SELL']),
  symbol: z.string().min(2).max(24),
  confidence: z.number().int().min(0).max(100),
  entryPrice: z.string().max(40),
  timeframe: z.string().max(60),
  test: z.boolean().optional(),
})

export const Route = createFileRoute('/api/alerts/whatsapp')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown
        try { body = await request.json() } catch { return Response.json({ error: 'Invalid JSON.' }, { status: 400 }) }
        const parsed = input.safeParse(body)
        if (!parsed.success) return Response.json({ error: 'Invalid WhatsApp alert details.' }, { status: 400 })

        const token = process.env.WHATSAPP_ACCESS_TOKEN
        const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID
        const template = process.env.WHATSAPP_TEMPLATE_NAME
        const allowedRecipient = process.env.WHATSAPP_ALLOWED_RECIPIENT
        if (!token || !phoneId || !template || !allowedRecipient) {
          return Response.json({ error: 'WhatsApp is not connected. Configure WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_TEMPLATE_NAME and WHATSAPP_ALLOWED_RECIPIENT in Netlify.' }, { status: 503 })
        }

        const { to, direction, symbol, confidence, entryPrice, timeframe, test } = parsed.data
        if (to !== allowedRecipient) return Response.json({ error: 'This WhatsApp recipient is not authorized for this app.' }, { status: 403 })
        const label = test ? 'TEST ALERT' : `${direction} SIGNAL`
        const payload = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to,
          type: 'template',
          template: {
            name: template,
            language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en_US' },
            components: [{
              type: 'body',
              parameters: [
                { type: 'text', text: label },
                { type: 'text', text: symbol },
                { type: 'text', text: direction },
                { type: 'text', text: String(confidence) },
                { type: 'text', text: entryPrice },
                { type: 'text', text: timeframe },
              ],
            }],
          },
        }
        try {
          const response = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`, {
            method: 'POST',
            headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
            body: JSON.stringify(payload),
            redirect: 'error',
            signal: AbortSignal.timeout(10000),
          })
          if (!response.ok) {
            const data = await response.json().catch(() => null) as { error?: { message?: string; code?: number } } | null
            const message = data?.error?.message?.slice(0, 240) || `Meta WhatsApp API returned ${response.status}.`
            return Response.json({ error: message }, { status: 502 })
          }
          return Response.json({ sent: true }, { headers: { 'cache-control': 'no-store' } })
        } catch {
          return Response.json({ error: 'Could not reach Meta WhatsApp Cloud API.' }, { status: 504 })
        }
      },
    },
  },
})
