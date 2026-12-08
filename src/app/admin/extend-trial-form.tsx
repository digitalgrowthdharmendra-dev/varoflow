"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

const OPTIONS = [7, 14, 30];

export function ExtendTrialForm({ accountId, accountName }: { accountId: string; accountName: string }) {
  const router = useRouter();
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/accounts/${accountId}/trial`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error ?? "Could not extend the trial");
        return;
      }
      toast.success(`Trial for ${accountName} extended by ${days} days`);
      router.refresh();
    } catch {
      toast.error("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex items-center gap-2">
      <label className="sr-only" htmlFor={`days-${accountId}`}>Days to add for {accountName}</label>
      <select
        id={`days-${accountId}`}
        value={days}
        onChange={(e) => setDays(Number(e.target.value))}
        className="h-8 rounded-md border bg-background px-2 text-sm"
        disabled={busy}
      >
        {OPTIONS.map((d) => (
          <option key={d} value={d}>+{d} days</option>
        ))}
      </select>
      <Button type="submit" size="sm" variant="outline" disabled={busy}>
        {busy ? "Saving…" : "Extend"}
      </Button>
    </form>
  );
}
