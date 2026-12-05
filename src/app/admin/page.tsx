import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UnauthorizedError } from "@/lib/auth/account";
import { supabaseAdmin } from "@/lib/automations/admin-client";
import { requirePlatformAdmin, type AccountOverviewRow } from "@/lib/platform-admin";
import { ExtendTrialForm } from "./extend-trial-form";

// Operator console. English-only on purpose: it is for the Varoflow
// team, not customers. Anyone not on PLATFORM_ADMIN_EMAILS gets a 404
// so the page's existence is not advertised.
export const metadata: Metadata = {
  title: "Platform admin",
  robots: { index: false, follow: false, nocache: true },
};
export const dynamic = "force-dynamic";

const PAID = new Set(["active", "authenticated", "pending"]);

function fmtDate(v: string | null) {
  if (!v) return "–";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(v));
}

function statusVariant(row: AccountOverviewRow): "default" | "secondary" | "destructive" | "outline" {
  if (row.status && PAID.has(row.status)) return "default";
  if (row.status === "trialing" && row.trial_ends_at && new Date(row.trial_ends_at) > new Date()) return "secondary";
  if (row.status === "halted" || row.status === "expired") return "destructive";
  return "outline";
}

function statusLabel(row: AccountOverviewRow) {
  if (!row.status) return "no subscription";
  if (row.status === "trialing" && row.trial_ends_at && new Date(row.trial_ends_at) <= new Date()) return "trial ended";
  if (row.cancel_at_period_end) return `${row.status}, cancelling`;
  return row.status;
}

export default async function PlatformAdminPage() {
  try {
    await requirePlatformAdmin();
  } catch (err) {
    if (err instanceof UnauthorizedError) redirect("/login");
    notFound();
  }

  const db = supabaseAdmin();
  const [{ data, error }, { data: plans }] = await Promise.all([
    db.rpc("platform_account_overview"),
    db.from("plans").select("id, name, price_monthly").order("sort_order"),
  ]);

  if (error) {
    console.error("[admin] overview failed:", error.message);
    return (
      <main className="mx-auto max-w-6xl p-6">
        <h1 className="text-2xl font-semibold">Platform admin</h1>
        <p className="mt-4 text-destructive">
          Could not load accounts. Check that migration 062 is applied and SUPABASE_SERVICE_ROLE_KEY is set.
        </p>
      </main>
    );
  }

  const rows = (data ?? []) as AccountOverviewRow[];
  const priceOf = new Map((plans ?? []).map((p) => [p.id as string, Number(p.price_monthly)]));
  const now = new Date();
  const paying = rows.filter((r) => r.status && PAID.has(r.status));
  const trialing = rows.filter((r) => r.status === "trialing" && r.trial_ends_at && new Date(r.trial_ends_at) > now);
  const mrrPaise = paying.reduce((sum, r) => sum + (r.plan_id ? priceOf.get(r.plan_id) ?? 0 : 0), 0);
  const connected = rows.filter((r) => r.whatsapp_connected).length;

  const stats = [
    { label: "Accounts", value: rows.length.toLocaleString("en-IN") },
    { label: "Paying", value: paying.length.toLocaleString("en-IN") },
    { label: "In trial", value: trialing.length.toLocaleString("en-IN") },
    { label: "WhatsApp connected", value: connected.toLocaleString("en-IN") },
    {
      label: "MRR before GST",
      value: new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(mrrPaise / 100),
    },
  ];

  return (
    <main className="mx-auto max-w-7xl p-6">
      <h1 className="text-2xl font-semibold">Platform admin</h1>
      <p className="mt-1 text-sm text-muted-foreground">Every Varoflow workspace, newest first. Paid plans are managed in Razorpay.</p>

      <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg border p-4">
            <dt className="text-sm text-muted-foreground">{s.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>

      {rows.length === 0 ? (
        <p className="mt-10 text-muted-foreground">No workspaces yet. They appear here as soon as someone signs up.</p>
      ) : (
        <div className="mt-8 overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Workspace</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Trial ends / renews</TableHead>
                <TableHead className="text-right">Members</TableHead>
                <TableHead className="text-right">Contacts</TableHead>
                <TableHead>WhatsApp</TableHead>
                <TableHead>Last message</TableHead>
                <TableHead>Signed up</TableHead>
                <TableHead>Extend trial</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.account_id}>
                  <TableCell>
                    <div className="font-medium">{r.account_name}</div>
                    <div className="text-xs text-muted-foreground">{r.owner_email ?? "–"}</div>
                  </TableCell>
                  <TableCell className="capitalize">{r.plan_id ?? "–"}</TableCell>
                  <TableCell>
                    <Badge variant={statusVariant(r)}>{statusLabel(r)}</Badge>
                  </TableCell>
                  <TableCell>{fmtDate(r.status === "trialing" ? r.trial_ends_at : r.current_period_end)}</TableCell>
                  <TableCell className="text-right tabular-nums">{Number(r.members).toLocaleString("en-IN")}</TableCell>
                  <TableCell className="text-right tabular-nums">{Number(r.contacts).toLocaleString("en-IN")}</TableCell>
                  <TableCell>{r.whatsapp_connected ? "Connected" : "Not connected"}</TableCell>
                  <TableCell>{fmtDate(r.last_message_at)}</TableCell>
                  <TableCell>{fmtDate(r.created_at)}</TableCell>
                  <TableCell>
                    {r.status && PAID.has(r.status) ? (
                      <span className="text-xs text-muted-foreground">Paid</span>
                    ) : (
                      <ExtendTrialForm accountId={r.account_id} accountName={r.account_name} />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </main>
  );
}
