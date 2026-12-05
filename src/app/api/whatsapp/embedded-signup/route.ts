// POST /api/whatsapp/embedded-signup — admin+.
// Body: { code, phone_number_id, waba_id } from Meta's Embedded Signup
// popup. Exchanges the code for a business token, then hands off to the
// existing connect logic (/api/whatsapp/config POST) with a fresh
// two-step PIN so the number is registered for webhooks in one go.

import { NextResponse } from 'next/server'

import { requireRole, toErrorResponse } from '@/lib/auth/account'
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit'
import {
  EmbeddedSignupError,
  exchangeCodeForToken,
  generateTwoStepPin,
  parseEmbeddedSignupBody,
} from '@/lib/whatsapp/embedded-signup'
import { POST as saveWhatsAppConfig } from '../config/route'

export async function POST(request: Request) {
  try {
    const { userId } = await requireRole('admin')
    const limit = checkRateLimit(`whatsapp-es:${userId}`, RATE_LIMITS.whatsappAdmin)
    if (!limit.success) return rateLimitResponse(limit)

    const parsed = parseEmbeddedSignupBody(await request.json().catch(() => null))
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
    const { code, phoneNumberId, wabaId } = parsed.value

    const accessToken = await exchangeCodeForToken(code)
    const pin = generateTwoStepPin()

    // Reuse the manual-connect path verbatim: ownership check, Meta
    // verification, WABA match, /register with the PIN, subscribed_apps,
    // encryption and the row write all stay in one place.
    const forwarded = new Request(new URL('/api/whatsapp/config', request.url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone_number_id: phoneNumberId,
        waba_id: wabaId,
        access_token: accessToken,
        pin,
      }),
    })
    const res = await saveWhatsAppConfig(forwarded)
    const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>

    // The PIN is shown once so the customer can store it; Meta asks for
    // it if the number is ever moved to another provider.
    const registered = res.ok && payload.registered !== false && payload.success !== false
    return NextResponse.json(
      { ...payload, two_step_pin: registered ? pin : undefined, via: 'embedded_signup' },
      { status: res.status },
    )
  } catch (err) {
    if (err instanceof EmbeddedSignupError) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    return toErrorResponse(err)
  }
}
