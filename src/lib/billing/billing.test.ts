import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { evaluateGate, type Entitlements } from './entitlements';
import { verifySubscriptionPaymentSignature, verifyWebhookSignature } from './razorpay';
import { isLive, matchSubscription, patchFromSubscription, readNotes } from './subscription-state';

const ent = (over: Partial<Entitlements> = {}): Entitlements => ({
  planId: 'starter',
  planName: 'Starter',
  status: 'active',
  hasAccess: true,
  trialEndsAt: null,
  currentPeriodEnd: null,
  maxSeats: 3,
  maxContacts: 2000,
  features: { broadcasts: true, ai: false, api: false },
  ...over,
});

describe('verifyWebhookSignature', () => {
  const secret = 'whsec_test';
  const body = '{"event":"subscription.activated"}';
  const sig = createHmac('sha256', secret).update(body).digest('hex');

  it('accepts a correct signature over the raw body', () => {
    expect(verifyWebhookSignature(body, sig, secret)).toBe(true);
  });
  it('rejects a tampered body, a wrong signature, or a missing secret', () => {
    expect(verifyWebhookSignature(body + ' ', sig, secret)).toBe(false);
    expect(verifyWebhookSignature(body, sig.replace(/.$/, '0'), secret)).toBe(false);
    expect(verifyWebhookSignature(body, null, secret)).toBe(false);
    expect(verifyWebhookSignature(body, sig, undefined)).toBe(false);
  });
});

describe('verifySubscriptionPaymentSignature', () => {
  it('checks HMAC(payment_id|subscription_id) with the key secret', () => {
    const secret = 'key_secret';
    const sig = createHmac('sha256', secret).update('pay_1|sub_1').digest('hex');
    expect(verifySubscriptionPaymentSignature('pay_1', 'sub_1', sig, secret)).toBe(true);
    expect(verifySubscriptionPaymentSignature('pay_1', 'sub_2', sig, secret)).toBe(false);
    expect(verifySubscriptionPaymentSignature('', 'sub_1', sig, secret)).toBe(false);
  });
});

describe('readNotes', () => {
  it('reads account and plan ids, and treats Razorpay empty-array notes as none', () => {
    expect(readNotes({ notes: { account_id: 'a1', plan_id: 'growth' } })).toEqual({ accountId: 'a1', planId: 'growth' });
    expect(readNotes({ notes: [] })).toEqual({ accountId: null, planId: null });
  });
});

describe('patchFromSubscription', () => {
  const base = { id: 'sub_1', plan_id: 'plan_x', customer_id: 'cust_1', current_end: 1_800_000_000 };

  it('switches plan only when the subscription is live', () => {
    const live = patchFromSubscription({ ...base, status: 'active' }, 'growth');
    expect(live).toMatchObject({ status: 'active', plan_id: 'growth', pending_plan_id: null, razorpay_customer_id: 'cust_1' });
    expect(live?.current_period_end).toBe(new Date(1_800_000_000 * 1000).toISOString());

    const halted = patchFromSubscription({ ...base, status: 'halted' }, 'growth');
    expect(halted).toMatchObject({ status: 'halted' });
    expect(halted).not.toHaveProperty('plan_id');
  });
  it('ignores unknown statuses and never writes trialing from Razorpay', () => {
    expect(patchFromSubscription({ ...base, status: 'weird' }, null)).toBeNull();
    expect(patchFromSubscription({ ...base, status: 'trialing' }, null)).toBeNull();
  });
});

describe('matchSubscription / isLive', () => {
  const row = { razorpay_subscription_id: 'sub_old', pending_razorpay_subscription_id: 'sub_new' };
  it('routes ids to the right slot', () => {
    expect(matchSubscription(row, 'sub_old')).toBe('current');
    expect(matchSubscription(row, 'sub_new')).toBe('pending');
    expect(matchSubscription(row, 'sub_other')).toBe('none');
  });
  it('treats only active and authenticated as live', () => {
    expect(isLive('active')).toBe(true);
    expect(isLive('authenticated')).toBe(true);
    expect(isLive('created')).toBe(false);
    expect(isLive('halted')).toBe(false);
  });
});

describe('evaluateGate', () => {
  it('allows when there is no billing row', () => {
    expect(evaluateGate(null, { feature: 'api' })).toEqual({ ok: true });
  });
  it('blocks everything when access has lapsed, with a trial-specific message', () => {
    const r = evaluateGate(ent({ status: 'trialing', hasAccess: false }), {});
    expect(r).toMatchObject({ ok: false, code: 'plan_inactive' });
    if (!r.ok) expect(r.message).toMatch(/trial has ended/);
  });
  it('blocks features the plan lacks', () => {
    expect(evaluateGate(ent(), { feature: 'api' })).toMatchObject({ ok: false, code: 'plan_feature' });
    expect(evaluateGate(ent(), { feature: 'broadcasts' })).toEqual({ ok: true });
  });
  it('blocks a seat that would exceed the plan, counting the new one', () => {
    expect(evaluateGate(ent(), { seatsInUse: 2 })).toEqual({ ok: true });
    expect(evaluateGate(ent(), { seatsInUse: 3 })).toMatchObject({ ok: false, code: 'plan_limit_seats' });
  });
});
