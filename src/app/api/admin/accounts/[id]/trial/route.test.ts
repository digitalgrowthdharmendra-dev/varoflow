import { beforeEach, describe, expect, it, vi } from 'vitest';

const getUser = vi.fn();
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser } }) }));

const rpc = vi.fn();
const insert = vi.fn();
vi.mock('@/lib/automations/admin-client', () => ({
  supabaseAdmin: () => ({ rpc, from: () => ({ insert }) }),
}));

import { POST } from './route';

const ID = '10000000-0000-4000-8000-000000000001';
const call = (body: unknown, id = ID) =>
  POST(new Request(`http://localhost/api/admin/accounts/${id}/trial`, { method: 'POST', body: JSON.stringify(body) }), {
    params: Promise.resolve({ id }),
  });
const admin = { id: 'u1', email: 'ops@varoflow.com', email_confirmed_at: '2026-01-01T00:00:00Z' };

describe('POST /api/admin/accounts/:id/trial', () => {
  beforeEach(() => {
    vi.stubEnv('PLATFORM_ADMIN_EMAILS', 'ops@varoflow.com');
    getUser.mockReset().mockResolvedValue({ data: { user: admin } });
    rpc.mockReset().mockResolvedValue({ data: { status: 'trialing', plan_id: 'growth', trial_ends_at: '2026-12-20T00:00:00Z' }, error: null });
    insert.mockReset().mockResolvedValue({ error: null });
  });

  it('401 when signed out, 403 for a non-admin or unverified admin email', async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect((await call({ days: 7 })).status).toBe(401);
    getUser.mockResolvedValue({ data: { user: { ...admin, email: 'customer@shop.in' } } });
    expect((await call({ days: 7 })).status).toBe(403);
    getUser.mockResolvedValue({ data: { user: { ...admin, email_confirmed_at: null } } });
    expect((await call({ days: 7 })).status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('validates the id and body before touching the database', async () => {
    expect((await call({ days: 7 }, 'not-a-uuid')).status).toBe(400);
    expect((await call({ days: 500 })).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('extends the trial and writes an audit event', async () => {
    const res = await call({ days: 14 });
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('platform_extend_trial', { p_account_id: ID, p_days: 14, p_plan_id: null });
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'admin.trial_extended', account_id: ID, payload: expect.objectContaining({ by: 'ops@varoflow.com', days: 14 }) }),
    );
  });

  it('409 for an account on a live paid subscription', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '55000', hint: 'paid_subscription', message: 'x' } });
    expect((await call({ days: 7 })).status).toBe(409);
    expect(insert).not.toHaveBeenCalled();
  });

  it('404 when the account has no subscription row', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'P0002', message: 'x' } });
    expect((await call({ days: 7 })).status).toBe(404);
  });
});
