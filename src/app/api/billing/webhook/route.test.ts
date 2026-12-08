import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const syncSubscription = vi.fn();
vi.mock('@/lib/billing/sync', () => ({ syncSubscription: (...a: unknown[]) => syncSubscription(...a) }));

const maybeSingle = vi.fn();
const insert = vi.fn();
vi.mock('@/lib/automations/admin-client', () => ({
  supabaseAdmin: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle }) }),
      insert,
    }),
  }),
}));

import { POST } from './route';

const SECRET = 'test_webhook_secret';
const sign = (body: string) => createHmac('sha256', SECRET).update(body).digest('hex');
const req = (body: string, headers: Record<string, string> = {}) =>
  new Request('http://localhost/api/billing/webhook', { method: 'POST', body, headers });

const activated = JSON.stringify({
  event: 'subscription.activated',
  payload: { subscription: { entity: { id: 'sub_ABC', status: 'active', plan_id: 'plan_x', notes: { account_id: 'acc_1' } } } },
});

describe('POST /api/billing/webhook', () => {
  beforeEach(() => {
    vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', SECRET);
    syncSubscription.mockReset().mockResolvedValue({ outcome: 'promoted', accountId: 'acc_1' });
    maybeSingle.mockReset().mockResolvedValue({ data: null });
    insert.mockReset().mockResolvedValue({ error: null });
  });
  afterEach(() => vi.unstubAllEnvs());

  it('rejects an unsigned or mis-signed request without touching data', async () => {
    expect((await POST(req(activated))).status).toBe(400);
    expect((await POST(req(activated, { 'x-razorpay-signature': 'deadbeef' }))).status).toBe(400);
    expect(syncSubscription).not.toHaveBeenCalled();
  });

  it('syncs a signed subscription event and records it once', async () => {
    const res = await POST(req(activated, { 'x-razorpay-signature': sign(activated), 'x-razorpay-event-id': 'evt_1' }));
    expect(res.status).toBe(200);
    expect(syncSubscription).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ id: 'evt_1', event: 'subscription.activated', account_id: 'acc_1' }));
  });

  it('skips an event id it has already processed', async () => {
    maybeSingle.mockResolvedValue({ data: { id: 'evt_1' } });
    const res = await POST(req(activated, { 'x-razorpay-signature': sign(activated), 'x-razorpay-event-id': 'evt_1' }));
    expect(await res.json()).toMatchObject({ duplicate: true });
    expect(syncSubscription).not.toHaveBeenCalled();
  });

  it('acknowledges non-subscription events without syncing', async () => {
    const body = JSON.stringify({ event: 'payment.captured', payload: {} });
    const res = await POST(req(body, { 'x-razorpay-signature': sign(body) }));
    expect(res.status).toBe(200);
    expect(syncSubscription).not.toHaveBeenCalled();
  });

  it('returns 500 so Razorpay retries when our write fails', async () => {
    syncSubscription.mockRejectedValue(new Error('db down'));
    const res = await POST(req(activated, { 'x-razorpay-signature': sign(activated), 'x-razorpay-event-id': 'evt_2' }));
    expect(res.status).toBe(500);
    expect(insert).not.toHaveBeenCalled();
  });
});
