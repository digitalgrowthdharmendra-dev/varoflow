// ============================================================
// Razorpay Subscriptions: the small slice of the REST API Varoflow
// uses, plus signature checks. Server-only: reads secret env vars.
//
// Env:
//   RAZORPAY_KEY_ID          rzp_live_… / rzp_test_… (public, sent to Checkout)
//   RAZORPAY_KEY_SECRET      API secret (server only)
//   RAZORPAY_WEBHOOK_SECRET  secret typed into Dashboard → Webhooks
// ============================================================

import { createHmac, timingSafeEqual } from 'node:crypto';

const API_BASE = 'https://api.razorpay.com/v1';
const REQUEST_TIMEOUT_MS = 15_000;

export class RazorpayConfigError extends Error {
  constructor(missing: string) {
    super(`Razorpay is not configured: ${missing} is missing`);
    this.name = 'RazorpayConfigError';
  }
}

export class RazorpayApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'RazorpayApiError';
  }
}

export function razorpayKeyId(): string {
  const id = process.env.RAZORPAY_KEY_ID;
  if (!id) throw new RazorpayConfigError('RAZORPAY_KEY_ID');
  return id;
}

function keySecret(): string {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) throw new RazorpayConfigError('RAZORPAY_KEY_SECRET');
  return secret;
}

/** Constant-time compare of two hex strings. */
function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

function hmacHex(secret: string, data: string): string {
  return createHmac('sha256', secret).update(data).digest('hex');
}

/**
 * Webhook check: X-Razorpay-Signature = HMAC-SHA256(rawBody, webhookSecret).
 * Must be computed over the raw request text, before JSON parsing.
 */
export function verifyWebhookSignature(
  rawBody: string,
  signature: string | null,
  secret: string | undefined,
): boolean {
  if (!secret || !signature) return false;
  return safeEqualHex(hmacHex(secret, rawBody), signature);
}

/**
 * Checkout success handler check for subscriptions:
 * razorpay_signature = HMAC-SHA256(`${payment_id}|${subscription_id}`, keySecret).
 */
export function verifySubscriptionPaymentSignature(
  paymentId: string,
  subscriptionId: string,
  signature: string,
  secret: string = keySecret(),
): boolean {
  if (!paymentId || !subscriptionId || !signature) return false;
  return safeEqualHex(hmacHex(secret, `${paymentId}|${subscriptionId}`), signature);
}

export interface RazorpaySubscription {
  id: string;
  plan_id: string;
  status: string;
  customer_id?: string | null;
  current_start?: number | null;
  current_end?: number | null;
  ended_at?: number | null;
  short_url?: string;
  notes?: Record<string, string> | unknown[];
}

async function razorpayRequest<T>(
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
): Promise<T> {
  const auth = Buffer.from(`${razorpayKeyId()}:${keySecret()}`).toString('base64');
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: 'no-store',
  });
  const json = (await res.json().catch(() => null)) as
    | (T & { error?: { description?: string } })
    | null;
  if (!res.ok || !json) {
    const description = json?.error?.description ?? `HTTP ${res.status}`;
    throw new RazorpayApiError(`Razorpay ${method} ${path} failed: ${description}`, res.status);
  }
  return json;
}

/**
 * Create a subscription the customer authorises in Checkout.
 * total_count 120 = up to 10 years of monthly cycles (Razorpay requires
 * a finite count). The account id travels in notes so webhooks can be
 * routed even if our row was never written.
 */
export function createSubscription(params: {
  razorpayPlanId: string;
  accountId: string;
  planId: string;
}): Promise<RazorpaySubscription> {
  return razorpayRequest<RazorpaySubscription>('POST', '/subscriptions', {
    plan_id: params.razorpayPlanId,
    total_count: 120,
    quantity: 1,
    customer_notify: true,
    notes: { account_id: params.accountId, plan_id: params.planId },
  });
}

/** Cancel at the end of the current billing cycle (access kept until then). */
export function cancelSubscriptionAtCycleEnd(subscriptionId: string): Promise<RazorpaySubscription> {
  return razorpayRequest<RazorpaySubscription>(
    'POST',
    `/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`,
    { cancel_at_cycle_end: 1 },
  );
}

/** Cancel immediately (used when replacing a subscription on a plan change). */
export function cancelSubscriptionNow(subscriptionId: string): Promise<RazorpaySubscription> {
  return razorpayRequest<RazorpaySubscription>(
    'POST',
    `/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`,
    { cancel_at_cycle_end: 0 },
  );
}
