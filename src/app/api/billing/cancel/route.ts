// POST /api/billing/cancel — owner only. Cancels the paid subscription
// at the end of the current billing cycle; access continues until then.

import { NextResponse } from 'next/server';

import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/automations/admin-client';
import { cancelSubscriptionAtCycleEnd, RazorpayApiError } from '@/lib/billing/razorpay';

export async function POST() {
  try {
    const ctx = await requireRole('owner');
    const admin = supabaseAdmin();
    const { data: sub, error } = await admin
      .from('account_subscriptions')
      .select('razorpay_subscription_id, status')
      .eq('account_id', ctx.accountId)
      .maybeSingle();
    if (error) throw error;
    if (!sub?.razorpay_subscription_id || !['active', 'authenticated', 'pending'].includes(sub.status)) {
      return NextResponse.json({ error: 'There is no active paid subscription to cancel.' }, { status: 400 });
    }

    const updated = await cancelSubscriptionAtCycleEnd(sub.razorpay_subscription_id);
    const { error: upErr } = await admin
      .from('account_subscriptions')
      .update({
        cancel_at_period_end: true,
        current_period_end: updated.current_end
          ? new Date(updated.current_end * 1000).toISOString()
          : undefined,
      })
      .eq('account_id', ctx.accountId);
    if (upErr) throw upErr;

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof RazorpayApiError) {
      console.error('[billing/cancel]', err.message);
      return NextResponse.json({ error: 'Could not cancel right now. Please try again.' }, { status: 502 });
    }
    return toErrorResponse(err);
  }
}
