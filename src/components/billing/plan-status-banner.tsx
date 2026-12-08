'use client';

// Shown above every app page when the trial is ending (≤ 5 days) or
// the account has lost access, with a link to Settings → Billing.
// Silent on any fetch error: billing must never block the CRM.

import Link from 'next/link';
import { useEffect, useState } from 'react';

interface BannerState {
  tone: 'warn' | 'bad';
  text: string;
}

const WARN_DAYS = 5;

export function PlanStatusBanner() {
  const [state, setState] = useState<BannerState | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/billing', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.entitlements) return;
        const e = data.entitlements as { status: string; hasAccess: boolean; trialEndsAt: string | null; planName: string };
        if (!e.hasAccess) {
          setState({
            tone: 'bad',
            text:
              e.status === 'trialing'
                ? 'Your free trial has ended. Choose a plan to keep adding contacts, sending broadcasts and inviting your team.'
                : 'Your subscription is inactive. Renew it to keep adding contacts, sending broadcasts and inviting your team.',
          });
          return;
        }
        if (e.status === 'trialing' && e.trialEndsAt) {
          const days = Math.max(0, Math.ceil((new Date(e.trialEndsAt).getTime() - Date.now()) / 86_400_000));
          if (days <= WARN_DAYS) {
            setState({
              tone: 'warn',
              text: `Your free trial of ${e.planName} ends in ${days} day${days === 1 ? '' : 's'}. Choose a plan to keep everything running.`,
            });
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!state) return null;
  const tone =
    state.tone === 'bad'
      ? 'border-destructive/40 bg-destructive/10 text-foreground'
      : 'border-amber-500/40 bg-amber-500/10 text-foreground';
  return (
    <div role="status" className={`mb-4 flex flex-col gap-2 rounded-lg border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between ${tone}`}>
      <span>{state.text}</span>
      <Link href="/settings?tab=billing" className="shrink-0 font-medium text-primary underline-offset-4 hover:underline">
        View plans
      </Link>
    </div>
  );
}
