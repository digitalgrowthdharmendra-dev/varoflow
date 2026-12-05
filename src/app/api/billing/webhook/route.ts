// POST /api/billing/webhook — Razorpay webhook receiver.
//
// Razorpay Dashboard → Webhooks: URL https://app.varoflow.com/api/billing/webhook,
// secret = RAZORPAY_WEBHOOK_SECRET, events: subscription.* (authenticated,
// activated, charged, pending, halted, cancelled, completed, paused,
// resumed, updated).
//
// Security: HMAC over the raw body; unsigned or mis-signed requests get
// 400 and touch nothing. Idempotent on x-razorpay-event-id. Returns 200
// for events it ignores so Razorpay does not retry them; 500 only when
// our own write failed, so Razorpay retries.

import { NextResponse } from 'next/server';

import { supabaseAdmin } from '@/lib/automations/admin-client';
import { verifyWebhookSignature, type RazorpaySubscription } from '@/lib/billing/razorpay';
import { syncSubscription } from '@/lib/billing/sync';

export const dynamic = 'force-dynamic';

interface WebhookBody {
  event?: string;
  payload?: { subscription?: { entity?: RazorpaySubscription } };
}

export async function POST(request: Request) {
  const raw = await request.text();
  const signature = request.headers.get('x-razorpay-signature');
  if (!verifyWebhookSignature(raw, signature, process.env.RAZORPAY_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: 'invalid signature' }, { status: 400 });
  }

  let body: WebhookBody;
  try {
    body = JSON.parse(raw) as WebhookBody;
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }

  const event = typeof body.event === 'string' ? body.event : 'unknown';
  const entity = body.payload?.subscription?.entity;
  if (!event.startsWith('subscription.') || !entity?.id) {
    return NextResponse.json({ ok: true, ignored: event });
  }

  const admin = supabaseAdmin();
  const eventId = request.headers.get('x-razorpay-event-id');

  if (eventId) {
    const { data: seen } = await admin
      .from('billing_events')
      .select('id')
      .eq('id', eventId)
      .maybeSingle();
    if (seen) return NextResponse.json({ ok: true, duplicate: true });
  }

  try {
    const result = await syncSubscription(admin, entity);
    if (eventId) {
      await admin.from('billing_events').insert({
        id: eventId,
        event,
        account_id: result.accountId,
        payload: body,
      });
    }
    return NextResponse.json({ ok: true, outcome: result.outcome });
  } catch (err) {
    console.error('[billing/webhook] sync failed', event, entity.id, err);
    return NextResponse.json({ error: 'sync failed' }, { status: 500 });
  }
}
