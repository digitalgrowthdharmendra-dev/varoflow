// ============================================================
// Platform (super-admin) access for the Varoflow operator.
//
// Who is an operator: anyone whose VERIFIED login email is listed in
// PLATFORM_ADMIN_EMAILS (comma separated, case-insensitive). Unset or
// empty means nobody, so the panel is off by default.
//
// Operator reads and writes go through the service-role client and the
// SECURITY DEFINER functions in migration 062, which no client role can
// execute. This module is server-only (it imports the SSR client).
// ============================================================

import { createClient } from "@/lib/supabase/server";
import { ForbiddenError, UnauthorizedError } from "@/lib/auth/account";

export function parseAdminEmails(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.includes("@")),
  );
}

export function isPlatformAdminEmail(
  email: string | null | undefined,
  raw: string | undefined = process.env.PLATFORM_ADMIN_EMAILS,
): boolean {
  if (!email) return false;
  return parseAdminEmails(raw).has(email.trim().toLowerCase());
}

/** Body of POST /api/admin/accounts/:id/trial, or null when invalid. */
export function parseTrialBody(body: unknown): { days: number; plan_id?: string } | null {
  if (!body || typeof body !== "object") return null;
  const { days, plan_id } = body as Record<string, unknown>;
  if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > 90) return null;
  if (plan_id === undefined || plan_id === null || plan_id === "") return { days };
  if (typeof plan_id !== "string" || !/^[a-z0-9_-]{1,40}$/.test(plan_id)) return null;
  return { days, plan_id };
}

export interface PlatformAdmin {
  userId: string;
  email: string;
}

/**
 * Resolve the signed-in operator, or throw 401/403. An unconfirmed
 * email never counts: otherwise anyone could sign up with a listed
 * address and get in before verifying it.
 */
export async function requirePlatformAdmin(): Promise<PlatformAdmin> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new UnauthorizedError();
  if (!user.email || !user.email_confirmed_at || !isPlatformAdminEmail(user.email)) {
    throw new ForbiddenError();
  }
  return { userId: user.id, email: user.email };
}

export interface AccountOverviewRow {
  account_id: string;
  account_name: string;
  owner_email: string | null;
  created_at: string;
  plan_id: string | null;
  status: string | null;
  trial_ends_at: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  members: number;
  contacts: number;
  whatsapp_connected: boolean;
  last_message_at: string | null;
}
