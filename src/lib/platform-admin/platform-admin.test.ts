import { describe, expect, it } from 'vitest';
import { isPlatformAdminEmail, parseAdminEmails, parseTrialBody } from './index';

describe('platform admin allowlist', () => {
  it('is empty (nobody is admin) when the env var is unset or blank', () => {
    expect(parseAdminEmails(undefined).size).toBe(0);
    expect(isPlatformAdminEmail('a@b.com', '')).toBe(false);
    expect(isPlatformAdminEmail('a@b.com', ' , ')).toBe(false);
  });

  it('matches case-insensitively and ignores spacing', () => {
    const raw = ' Ops@Varoflow.com , founder@example.in ';
    expect(isPlatformAdminEmail('ops@varoflow.com', raw)).toBe(true);
    expect(isPlatformAdminEmail('FOUNDER@example.in ', raw)).toBe(true);
    expect(isPlatformAdminEmail('someone@varoflow.com', raw)).toBe(false);
  });

  it('never matches a missing email', () => {
    expect(isPlatformAdminEmail(null, 'a@b.com')).toBe(false);
    expect(isPlatformAdminEmail(undefined, 'a@b.com')).toBe(false);
  });
});

describe('parseTrialBody', () => {
  it('accepts whole days from 1 to 90 and an optional plan id', () => {
    expect(parseTrialBody({ days: 7 })).toEqual({ days: 7 });
    expect(parseTrialBody({ days: 90, plan_id: 'pro' })).toEqual({ days: 90, plan_id: 'pro' });
    expect(parseTrialBody({ days: 1, plan_id: '' })).toEqual({ days: 1 });
  });

  it('rejects out-of-range, fractional or non-numeric days and odd plan ids', () => {
    for (const b of [null, 'x', {}, { days: 0 }, { days: 91 }, { days: 1.5 }, { days: '7' }, { days: 7, plan_id: 'Pro; drop' }, { days: 7, plan_id: 3 }]) {
      expect(parseTrialBody(b)).toBeNull();
    }
  });
});
