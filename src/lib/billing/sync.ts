// ============================================================
// Apply a Razorpay subscription entity to `account_subscriptions`.
// Shared by the webhook (source of truth) and the checkout success
// handler (instant feedback). Idempotent: applying the same entity
// twice leaves the same row.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';

import { cancelSubscriptionNow, type RazorpaySubscription } from './razorpay';
import {
  isLive,
  matchSubscription,
  patchFromSubscription,
  readNotes,
} from './subscription-state';

interface SubscriptionRow {
  account_id: string;
  plan_id: string;
  razorpay_subscription_id: string | null;
  pending_razorpay_subscription_id: string | null;
  pending_plan_id: string | null;
}

const ROW_COLUMNS =
  'account_id, plan_id, razorpay_subscription_id, pending_razorpay_subscription_id, pending_plan_id';

export type SyncOutcome =
  | 'updated'
  | 'promoted'
  | 'ignored_unknown_account'
  | 'ignored_stale'
  | 'ignored_status';

async function findRow(
  admin: SupabaseClient,
  entity: RazorpaySubscription,
): Promise<SubscriptionRow | null> {
  const { data: byId } = await admin
    .from('account_subscriptions')
    .select(ROW_COLUMNS)
    .or(
      `razorpay_subscription_id.eq.${entity.id},pending_razorpay_subscription_id.eq.${entity.id}`,
    )
    .maybeSingle();
  if (byId) return byId as SubscriptionRow;

  const { accountId } = readNotes(entity);
  if (!accountId) return null;
  const { data: byAccount } = await admin
    .from('account_subscriptions')
    .select(ROW_COLUMNS)
    .eq('account_id', accountId)
    .maybeSingle();
  return (byAccount as SubscriptionRow | null) ?? null;
}

export async function syncSubscription(
  admin: SupabaseClient,
  entity: RazorpaySubscription,
): Promise<{ outcome: SyncOutcome; accountId: string | null }> {
  if (!/^sub_[A-Za-z0-9]+$/.test(entity.id)) {
    return { outcome: 'ignored_unknown_account', accountId: null };
  }
  const row = await findRow(admin, entity);
  if (!row) return { outcome: 'ignored_unknown_account', accountId: null };

  const match = matchSubscription(row, entity.id);
  const notesPlan = readNotes(entity).planId;

  if (match === 'pending' || (match === 'none' && !row.razorpay_subscription_id)) {
    // A new subscription (first purchase or plan change).
    if (!isLive(entity.status)) {
      return { outcome: 'ignored_status', accountId: row.account_id };
    }
    const planId = notesPlan ?? row.pending_plan_id ?? row.plan_id;
    const patch = patchFromSubscription(entity, planId);
    if (!patch) return { outcome: 'ignored_status', accountId: row.account_id };

    const oldId = row.razorpay_subscription_id;
    const { error } = await admin
      .from('account_subscriptions')
      .update({
        ...patch,
        plan_id: planId,
        pending_plan_id: null,
        pending_razorpay_subscription_id: null,
        last_event_at: new Date().toISOString(),
      })
      .eq('account_id', row.account_id);
    if (error) throw new Error(`account_subscriptions update failed: ${error.message}`);

    // Stop billing the replaced subscription. Best effort: a failure is
    // logged for the operator; the account already points at the new one.
    if (oldId && oldId !== entity.id) {
      await cancelSubscriptionNow(oldId).catch((err: unknown) => {
        console.error('[billing] could not cancel replaced subscription', oldId, err);
      });
    }
    return { outcome: 'promoted', accountId: row.account_id };
  }

  if (match === 'none') {
    // An old or foreign subscription id: never overwrite the live one.
    return { outcome: 'ignored_stale', accountId: row.account_id };
  }

  const patch = patchFromSubscription(entity, notesPlan);
  if (!patch) return { outcome: 'ignored_status', accountId: row.account_id };
  const { error } = await admin
    .from('account_subscriptions')
    .update({ ...patch, last_event_at: new Date().toISOString() })
    .eq('account_id', row.account_id);
  if (error) throw new Error(`account_subscriptions update failed: ${error.message}`);
  return { outcome: 'updated', accountId: row.account_id };
}
