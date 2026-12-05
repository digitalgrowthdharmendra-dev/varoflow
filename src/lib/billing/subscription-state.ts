// ============================================================
// Pure mapping from a Razorpay subscription entity to the columns of
// `account_subscriptions`. Kept free of I/O so it is unit-tested.
// ============================================================

import type { RazorpaySubscription } from './razorpay';

export const SUBSCRIPTION_STATUSES = [
  'trialing',
  'created',
  'authenticated',
  'active',
  'pending',
  'halted',
  'paused',
  'cancelled',
  'completed',
  'expired',
] as const;

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export function isSubscriptionStatus(value: unknown): value is SubscriptionStatus {
  return typeof value === 'string' && (SUBSCRIPTION_STATUSES as readonly string[]).includes(value);
}

/** Read `notes.account_id` / `notes.plan_id`; Razorpay sends `[]` for empty notes. */
export function readNotes(entity: Pick<RazorpaySubscription, 'notes'>): {
  accountId: string | null;
  planId: string | null;
} {
  const notes = entity.notes;
  if (!notes || Array.isArray(notes)) return { accountId: null, planId: null };
  const accountId = typeof notes.account_id === 'string' ? notes.account_id : null;
  const planId = typeof notes.plan_id === 'string' ? notes.plan_id : null;
  return { accountId, planId };
}

const toIso = (unix: number | null | undefined): string | null =>
  typeof unix === 'number' && unix > 0 ? new Date(unix * 1000).toISOString() : null;

export interface SubscriptionPatch {
  status: SubscriptionStatus;
  razorpay_subscription_id: string;
  razorpay_customer_id?: string | null;
  current_period_end?: string | null;
  plan_id?: string;
  pending_plan_id?: null;
  cancel_at_period_end?: boolean;
}

/**
 * Columns to write for a subscription entity received in a webhook.
 * `planId` is the Varoflow plan the subscription is for (from notes);
 * it becomes the account's plan once Razorpay has authorised or charged.
 * Returns null for statuses Varoflow does not store (unknown values).
 */
export function patchFromSubscription(
  entity: RazorpaySubscription,
  planId: string | null,
): SubscriptionPatch | null {
  if (!isSubscriptionStatus(entity.status) || entity.status === 'trialing') return null;

  const patch: SubscriptionPatch = {
    status: entity.status,
    razorpay_subscription_id: entity.id,
  };
  if (entity.customer_id) patch.razorpay_customer_id = entity.customer_id;
  const periodEnd = toIso(entity.current_end);
  if (periodEnd) patch.current_period_end = periodEnd;

  // The plan switches only once money (or a mandate) is in place.
  if (planId && (entity.status === 'active' || entity.status === 'authenticated')) {
    patch.plan_id = planId;
    patch.pending_plan_id = null;
    patch.cancel_at_period_end = false;
  }
  if (entity.status === 'cancelled' || entity.status === 'completed') {
    patch.cancel_at_period_end = false;
  }
  return patch;
}

export type SubscriptionMatch = 'current' | 'pending' | 'none';

/** Which of the account's two subscription slots an incoming id belongs to. */
export function matchSubscription(
  row: { razorpay_subscription_id: string | null; pending_razorpay_subscription_id: string | null },
  incomingId: string,
): SubscriptionMatch {
  if (row.razorpay_subscription_id === incomingId) return 'current';
  if (row.pending_razorpay_subscription_id === incomingId) return 'pending';
  return 'none';
}

/** A pending (new) subscription replaces the current one only once it is live. */
export function isLive(status: string): boolean {
  return status === 'active' || status === 'authenticated';
}
