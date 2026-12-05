import { describe, expect, it, vi } from 'vitest';

// A plain function, not vi.fn: vitest's spy inspects thenables it
// returns and would report the deliberate rejection below as a failure.
let dbResult: () => PromiseLike<{ error: Error | null }> = async () => ({ error: null });
vi.mock('@/lib/automations/admin-client', () => ({
  supabaseAdmin: () => ({ from: () => ({ select: () => ({ limit: () => dbResult() }) }) }),
}));

import { GET, HEAD } from './route';

describe('GET /api/health', () => {
  it('200 and no-store when the database answers', async () => {
    dbResult = async () => ({ error: null });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toMatchObject({ status: 'ok', checks: { database: 'ok' } });
  });

  it('503 without leaking the error when the database fails', async () => {
    dbResult = async () => ({ error: new Error('password authentication failed for user postgres') });
    const res = await GET();
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toContain('password');
  });

  it('503 when the database call throws', async () => {
    dbResult = () => Promise.reject(new Error('fetch failed'));
    expect((await HEAD()).status).toBe(503);
  });
});
