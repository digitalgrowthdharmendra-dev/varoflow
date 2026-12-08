// POST /api/billing/verify — called by the browser after Razorpay
// Checkout succeeds. Verifies Razorpay's signature, then syncs the
// subscription so the plan changes immediately. The webhook does the
// same later; both paths are idempotent.

import { NextResponse } from 'next/server';

import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/automations/admin-client';
import { verifySubscriptionPaymentSignature } from '@/lib/billing/razorpay';
import { syncSubscription } from '@/lib/billing/sync';

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('owner');
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const paymentId = typeof body?.razorpay_payment_id === 'string' ? body.razorpay_payment_id : '';
    const subscriptionId =
      typeof body?.razorpay_subscription_id === 'string' ? body.razorpay_subscription_id : '';
    const signature = typeof body?.razorpay_signature === 'string' ? body.razorpay_signature : '';

    if (!verifySubscriptionPaymentSignature(paymentId, subscriptionId, signature)) {
      return NextResponse.json({ error: 'Payment could not be verified.' }, { status: 400 });
    }

    const admin = supabaseAdmin();
    const { data: row, error } = await admin
      .from('account_subscriptions')
      .select('account_id')
      .eq('account_id', ctx.accountId)
      .eq('pending_razorpay_subscription_id', subscriptionId)
      .maybeSingle();
    if (error) throw error;
    if (!row) {
      // Already promoted by the webhook, or not this account's checkout.
      return NextResponse.json({ ok: true, alreadyApplied: true });
    }

    // A valid signature proves Razorpay authorised this subscription.
    const result = await syncSubscription(admin, {
      id: subscriptionId,
      plan_id: '',
      status: 'authenticated',
      notes: [],
    });
    return NextResponse.json({ ok: true, outcome: result.outcome });
  } catch (err) {
    return toErrorResponse(err);
  }
}
