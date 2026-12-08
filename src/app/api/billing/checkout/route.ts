// POST /api/billing/checkout { planId } — owner only.
// Creates a Razorpay subscription for the plan and returns what the
// browser needs to open Razorpay Checkout. The account's plan changes
// only when Razorpay confirms (verify route or webhook).

import { NextResponse } from 'next/server';

import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/automations/admin-client';
import {
  createSubscription,
  RazorpayApiError,
  RazorpayConfigError,
  razorpayKeyId,
} from '@/lib/billing/razorpay';
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit';
import { BRAND } from '@/config/brand';

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('owner');

    const limit = checkRateLimit(`billing:checkout:${ctx.userId}`, RATE_LIMITS.adminAction);
    if (!limit.success) return rateLimitResponse(limit);

    const body = (await request.json().catch(() => null)) as { planId?: unknown } | null;
    const planId = typeof body?.planId === 'string' ? body.planId : '';
    if (!planId) return NextResponse.json({ error: 'Choose a plan.' }, { status: 400 });

    const admin = supabaseAdmin();
    const { data: plan, error: planErr } = await admin
      .from('plans')
      .select('id, name, razorpay_plan_id, is_active')
      .eq('id', planId)
      .maybeSingle();
    if (planErr) throw planErr;
    if (!plan || !plan.is_active || !plan.razorpay_plan_id) {
      return NextResponse.json({ error: 'That plan is not available.' }, { status: 400 });
    }

    const { data: current, error: subErr } = await admin
      .from('account_subscriptions')
      .select('plan_id, status, razorpay_subscription_id')
      .eq('account_id', ctx.accountId)
      .maybeSingle();
    if (subErr) throw subErr;
    if (
      current?.razorpay_subscription_id &&
      current.plan_id === plan.id &&
      ['active', 'authenticated', 'pending'].includes(current.status)
    ) {
      return NextResponse.json({ error: `You are already on the ${plan.name} plan.` }, { status: 409 });
    }

    const subscription = await createSubscription({
      razorpayPlanId: plan.razorpay_plan_id,
      accountId: ctx.accountId,
      planId: plan.id,
    });

    const { error: upErr } = await admin.from('account_subscriptions').upsert(
      {
        account_id: ctx.accountId,
        plan_id: current?.plan_id ?? plan.id,
        pending_plan_id: plan.id,
        pending_razorpay_subscription_id: subscription.id,
      },
      { onConflict: 'account_id' },
    );
    if (upErr) throw upErr;

    return NextResponse.json({
      keyId: razorpayKeyId(),
      subscriptionId: subscription.id,
      name: BRAND.name,
      description: `${plan.name} plan`,
    });
  } catch (err) {
    if (err instanceof RazorpayConfigError) {
      console.error('[billing/checkout]', err.message);
      return NextResponse.json({ error: 'Payments are not set up yet. Please try again later.' }, { status: 503 });
    }
    if (err instanceof RazorpayApiError) {
      console.error('[billing/checkout]', err.message);
      return NextResponse.json({ error: 'Could not start checkout. Please try again.' }, { status: 502 });
    }
    return toErrorResponse(err);
  }
}
