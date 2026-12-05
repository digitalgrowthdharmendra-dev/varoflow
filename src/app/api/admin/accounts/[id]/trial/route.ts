import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import { toErrorResponse } from "@/lib/auth/account";
import { supabaseAdmin } from "@/lib/automations/admin-client";
import { parseTrialBody, requirePlatformAdmin } from "@/lib/platform-admin";


const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/admin/accounts/:id/trial  { days, plan_id? }
 * Operator-only: extend or restart an account's trial. Refused (409)
 * for accounts on a live paid subscription. Every change is recorded
 * in billing_events as an audit trail.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let admin;
  try {
    admin = await requirePlatformAdmin();
  } catch (err) {
    return toErrorResponse(err);
  }

  const { id } = await params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid account id" }, { status: 400 });
  }

  const parsed = parseTrialBody(await request.json().catch(() => null));
  if (!parsed) {
    return NextResponse.json({ error: "days must be a whole number from 1 to 90" }, { status: 400 });
  }
  const { days, plan_id } = parsed;

  const db = supabaseAdmin();
  const { data, error } = await db.rpc("platform_extend_trial", {
    p_account_id: id,
    p_days: days,
    p_plan_id: plan_id ?? null,
  });

  if (error) {
    if (error.hint === "paid_subscription") {
      return NextResponse.json(
        { error: "This account has a live paid subscription. Change it in Razorpay instead." },
        { status: 409 },
      );
    }
    if (error.code === "P0002") {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }
    if (error.code === "22023") {
      return NextResponse.json({ error: "Invalid days or plan" }, { status: 400 });
    }
    console.error("[admin/trial] rpc failed:", error.code, error.message);
    return NextResponse.json({ error: "Could not extend the trial" }, { status: 500 });
  }

  const { error: auditError } = await db.from("billing_events").insert({
    id: `admin:${randomUUID()}`,
    event: "admin.trial_extended",
    account_id: id,
    payload: { by: admin.email, days, plan_id: plan_id ?? null, trial_ends_at: data?.trial_ends_at ?? null },
  });
  if (auditError) console.error("[admin/trial] audit insert failed:", auditError.message);

  return NextResponse.json({
    status: data?.status,
    plan_id: data?.plan_id,
    trial_ends_at: data?.trial_ends_at,
  });
}
