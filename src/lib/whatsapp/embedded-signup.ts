// ============================================================
// WhatsApp Embedded Signup (Meta Tech Provider flow, v4) — server side.
//
// The browser runs Meta's popup and hands us three things:
//   code             one-time token code (expires in ~30 s)
//   phone_number_id  the customer's business number
//   waba_id          the customer's WhatsApp Business Account
// We exchange the code for a business integration token here, then the
// existing /api/whatsapp/config logic verifies, registers and subscribes
// exactly as for a manually pasted token.
//
// Docs: developers.facebook.com/documentation/business-messaging/whatsapp/
//       embedded-signup/onboarding-customers-as-a-tech-provider
// ============================================================

import { randomInt } from 'node:crypto'

const GRAPH_VERSION = 'v21.0'
const TIMEOUT_MS = 15_000

export class EmbeddedSignupError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'EmbeddedSignupError'
  }
}

export interface EmbeddedSignupInput {
  code: string
  phoneNumberId: string
  wabaId: string
}

const DIGITS = /^\d{5,25}$/

/** Validate the browser payload. Returns null and a message on bad input. */
export function parseEmbeddedSignupBody(
  body: unknown,
): { ok: true; value: EmbeddedSignupInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Invalid request body.' }
  const b = body as Record<string, unknown>
  const code = typeof b.code === 'string' ? b.code.trim() : ''
  const phoneNumberId = typeof b.phone_number_id === 'string' ? b.phone_number_id.trim() : ''
  const wabaId = typeof b.waba_id === 'string' ? b.waba_id.trim() : ''
  if (!code || code.length > 2048) return { ok: false, error: 'Missing signup code from Meta. Please try again.' }
  if (!DIGITS.test(phoneNumberId)) {
    return { ok: false, error: 'Meta did not return a phone number. Finish adding a number in the popup and try again.' }
  }
  if (!DIGITS.test(wabaId)) return { ok: false, error: 'Meta did not return a WhatsApp Business Account. Please try again.' }
  return { ok: true, value: { code, phoneNumberId, wabaId } }
}

/** Random 6-digit two-step verification PIN for a newly onboarded number. */
export function generateTwoStepPin(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0')
}

export function isEmbeddedSignupConfigured(): boolean {
  return Boolean(
    process.env.META_APP_ID &&
      process.env.META_APP_SECRET &&
      process.env.NEXT_PUBLIC_META_APP_ID &&
      process.env.NEXT_PUBLIC_META_ES_CONFIG_ID,
  )
}

/** First secret only: META_APP_SECRET may list several (docs/multi-waba.md). */
function primaryAppSecret(): string {
  const raw = process.env.META_APP_SECRET ?? ''
  return raw.split(',')[0]?.trim() ?? ''
}

/** Exchange the Embedded Signup code for the customer's business token. */
export async function exchangeCodeForToken(code: string): Promise<string> {
  const appId = process.env.META_APP_ID
  const secret = primaryAppSecret()
  if (!appId || !secret) {
    throw new EmbeddedSignupError('WhatsApp signup is not configured on this server.', 503)
  }
  const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token`)
  url.searchParams.set('client_id', appId)
  url.searchParams.set('client_secret', secret)
  url.searchParams.set('code', code)

  let res: Response
  try {
    res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch {
    throw new EmbeddedSignupError('Could not reach Meta. Please try again.', 502)
  }
  const json = (await res.json().catch(() => null)) as
    | { access_token?: string; error?: { message?: string } }
    | null
  if (!res.ok || !json?.access_token) {
    // The code is single-use and short-lived; an expired one is the usual cause.
    console.error('[embedded-signup] token exchange failed', res.status, json?.error?.message)
    throw new EmbeddedSignupError(
      'Meta did not accept the signup code (it expires after about 30 seconds). Please run the signup again.',
      400,
    )
  }
  return json.access_token
}
