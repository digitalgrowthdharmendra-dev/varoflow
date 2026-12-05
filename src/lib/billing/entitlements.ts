// ============================================================
// Plan entitlements for API routes. The database function
// `account_entitlements` (migration 061) is the source of truth; this
// module calls it with the service role and turns a failed check into
// a 402 response the UI can show.
// ============================================================

import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';

import { supabaseAdmin } from '@/lib/automations/admin-client';

export interface Entitlements {
  planId: string;
  planName: string;
  status: string;
  hasAccess: boolean;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  maxSeats: number;
  maxContacts: number;
  features: { broadcasts: boolean; ai: boolean; api: boolean };
}

interface EntitlementRow {
  plan_id: string;
  plan_name: string;
  status: string;
  has_access: boolean;
  trial_ends_at: string | null;
  current_period_end: string | null;
  max_seats: number;
  max_contacts: number;
  feature_broadcasts: boolean;
  feature_ai: boolean;
  feature_api: boolean;
}

export function toEntitlements(row: EntitlementRow): Entitlements {
  return {
    planId: row.plan_id,
    planName: row.plan_name,
    status: row.status,
    hasAccess: row.has_access,
    trialEndsAt: row.trial_ends_at,
    currentPeriodEnd: row.current_period_end,
    maxSeats: row.max_seats,
    maxContacts: row.max_contacts,
    features: {
      broadcasts: row.feature_broadcasts,
      ai: row.feature_ai,
      api: row.feature_api,
    },
  };
}

/** null when the account has no subscription row (pre-billing data). */
export async function getEntitlements(
  accountId: string,
  client: SupabaseClient = supabaseAdmin(),
): Promise<Entitlements | null> {
  const { data, error } = await client.rpc('account_entitlements', {
    target_account_id: accountId,
  });
  if (error) throw new Error(`account_entitlements failed: ${error.message}`);
  const row = (Array.isArray(data) ? data[0] : data) as EntitlementRow | undefined;
  return row ? toEntitlements(row) : null;
}

export type PlanFeature = 'broadcasts' | 'ai' | 'api';

const FEATURE_LABEL: Record<PlanFeature, string> = {
  broadcasts: 'Broadcasts',
  ai: 'The AI assistant',
  api: 'API access',
};

export type GateResult = { ok: true } | { ok: false; code: string; message: string };

/** Pure decision, unit-tested. `ent` null = no billing row: allow. */
export function evaluateGate(
  ent: Entitlements | null,
  check: { feature?: PlanFeature; seatsInUse?: number; adding?: number },
): GateResult {
  if (!ent) return { ok: true };
  if (!ent.hasAccess) {
    return {
      ok: false,
      code: 'plan_inactive',
      message:
        ent.status === 'trialing'
          ? 'Your free trial has ended. Choose a plan in Settings → Billing to continue.'
          : 'Your Varoflow subscription is inactive. Renew it in Settings → Billing to continue.',
    };
  }
  if (check.feature && !ent.features[check.feature]) {
    return {
      ok: false,
      code: 'plan_feature',
      message: `${FEATURE_LABEL[check.feature]} is not included in the ${ent.planName} plan. Upgrade in Settings → Billing.`,
    };
  }
  if (check.seatsInUse !== undefined) {
    const after = check.seatsInUse + (check.adding ?? 1);
    if (after > ent.maxSeats) {
      return {
        ok: false,
        code: 'plan_limit_seats',
        message: `Your ${ent.planName} plan includes ${ent.maxSeats} team members, counting pending invites. Upgrade in Settings → Billing to add more.`,
      };
    }
  }
  return { ok: true };
}

/**
 * Route helper: returns a 402 response to send back, or null to carry on.
 *   const blocked = await planGate(ctx.accountId, { feature: 'api' });
 *   if (blocked) return blocked;
 * Fails open (logs, allows) if the entitlement lookup itself errors, so
 * a billing outage never takes the CRM down.
 */
export async function planGate(
  accountId: string,
  check: { feature?: PlanFeature; countSeats?: boolean } = {},
): Promise<NextResponse | null> {
  let ent: Entitlements | null;
  let seatsInUse: number | undefined;
  try {
    ent = await getEntitlements(accountId);
    if (check.countSeats && ent) seatsInUse = await countSeatsInUse(accountId);
  } catch (err) {
    console.error('[planGate] entitlement lookup failed, allowing:', err);
    return null;
  }
  const result = evaluateGate(ent, { feature: check.feature, seatsInUse });
  if (result.ok) return null;
  return NextResponse.json({ error: result.message, code: result.code }, { status: 402 });
}

/** Members plus unexpired, unaccepted invites: what a new invite would add to. */
export async function countSeatsInUse(
  accountId: string,
  client: SupabaseClient = supabaseAdmin(),
): Promise<number> {
  const [members, invites] = await Promise.all([
    client.from('profiles').select('user_id', { count: 'exact', head: true }).eq('account_id', accountId),
    client
      .from('account_invitations')
      .select('id', { count: 'exact', head: true })
      .eq('account_id', accountId)
      .is('accepted_at', null)
      .gt('expires_at', new Date().toISOString()),
  ]);
  if (members.error) throw new Error(`member count failed: ${members.error.message}`);
  if (invites.error) throw new Error(`invite count failed: ${invites.error.message}`);
  return (members.count ?? 0) + (invites.count ?? 0);
}

/**
 * Public API variant: never throws for billing lookups (fails open) and
 * returns the decision for the caller to map onto its own error shape.
 */
export async function checkPlan(
  accountId: string,
  check: { feature?: PlanFeature; contactsToAdd?: number },
  client: SupabaseClient = supabaseAdmin(),
): Promise<GateResult> {
  try {
    const ent = await getEntitlements(accountId, client);
    const base = evaluateGate(ent, { feature: check.feature });
    if (!base.ok || !ent || !check.contactsToAdd) return base;
    const { count, error } = await client
      .from('contacts')
      .select('id', { count: 'exact', head: true })
      .eq('account_id', accountId);
    if (error) throw error;
    if ((count ?? 0) + check.contactsToAdd > ent.maxContacts) {
      return {
        ok: false,
        code: 'plan_limit_contacts',
        message: `Your ${ent.planName} plan allows up to ${ent.maxContacts} contacts. Upgrade in Settings → Billing to add more.`,
      };
    }
    return base;
  } catch (err) {
    console.error('[checkPlan] entitlement lookup failed, allowing:', err);
    return { ok: true };
  }
}
