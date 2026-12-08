// GET /api/billing — the Settings → Billing page's data: current plan,
// status, usage against limits, and the plan catalogue. Any member.

import { NextResponse } from 'next/server';

import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { countSeatsInUse, getEntitlements } from '@/lib/billing/entitlements';
import { supabaseAdmin } from '@/lib/automations/admin-client';

export async function GET() {
  try {
    const ctx = await getCurrentAccount();
    const admin = supabaseAdmin();

    const [entitlements, seats, contacts, plans, sub] = await Promise.all([
      getEntitlements(ctx.accountId, admin),
      countSeatsInUse(ctx.accountId, admin),
      admin
        .from('contacts')
        .select('id', { count: 'exact', head: true })
        .eq('account_id', ctx.accountId),
      admin
        .from('plans')
        .select(
          'id, name, description, price_monthly, currency, max_seats, max_contacts, feature_broadcasts, feature_ai, feature_api, razorpay_plan_id',
        )
        .eq('is_active', true)
        .order('sort_order'),
      admin
        .from('account_subscriptions')
        .select('cancel_at_period_end, razorpay_subscription_id, pending_plan_id')
        .eq('account_id', ctx.accountId)
        .maybeSingle(),
    ]);

    if (plans.error) throw plans.error;

    return NextResponse.json({
      role: ctx.role,
      entitlements,
      cancelAtPeriodEnd: sub.data?.cancel_at_period_end ?? false,
      hasPaidSubscription: Boolean(sub.data?.razorpay_subscription_id),
      usage: { seats, contacts: contacts.count ?? 0 },
      plans: (plans.data ?? []).map(({ razorpay_plan_id, ...p }) => ({
        ...p,
        purchasable: Boolean(razorpay_plan_id),
      })),
      checkoutEnabled: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
