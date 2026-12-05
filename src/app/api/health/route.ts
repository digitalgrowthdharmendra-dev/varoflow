import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/automations/admin-client";

// Public liveness + readiness probe for uptime monitoring (Better Stack,
// UptimeRobot, Hostinger). Returns 200 when the app can reach the
// database, 503 otherwise. Says nothing about why, so it leaks no
// internals; details go to the server log.
export const dynamic = "force-dynamic";

const DB_TIMEOUT_MS = 3000;
const NO_STORE = { "Cache-Control": "no-store" };

async function checkDatabase(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<{ error: Error }>((resolve) => {
    timer = setTimeout(() => resolve({ error: new Error("timeout") }), DB_TIMEOUT_MS);
  });
  try {
    // Inside the try: supabaseAdmin() throws if its env vars are missing.
    const query = supabaseAdmin().from("plans").select("id").limit(1);
    const { error } = await Promise.race([query, timeout]);
    if (error) console.error("[health] database check failed:", error.message);
    return !error;
  } catch (err) {
    console.error("[health] database check threw:", err);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET() {
  const database = await checkDatabase();
  const ok = database;
  return NextResponse.json(
    { status: ok ? "ok" : "degraded", checks: { database: database ? "ok" : "fail" }, time: new Date().toISOString() },
    { status: ok ? 200 : 503, headers: NO_STORE },
  );
}

export async function HEAD() {
  const ok = await checkDatabase();
  return new NextResponse(null, { status: ok ? 200 : 503, headers: NO_STORE });
}
