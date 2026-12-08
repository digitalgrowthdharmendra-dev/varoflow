'use client';

// ============================================================
// BillingSettings — Settings → Billing (Varoflow)
//
// Shows the account's plan, status and usage, and lets the owner start
// or change a Razorpay subscription. The plan changes only after
// Razorpay confirms: the Checkout success handler calls
// /api/billing/verify (instant) and the webhook confirms again.
// ============================================================

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Check, Loader2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { BRAND } from '@/config/brand';
import { SettingsPanelHead } from './settings-panel-head';

interface Plan {
  id: string;
  name: string;
  description: string | null;
  price_monthly: number;
  currency: string;
  max_seats: number;
  max_contacts: number;
  feature_broadcasts: boolean;
  feature_ai: boolean;
  feature_api: boolean;
  purchasable: boolean;
}

interface BillingData {
  role: 'owner' | 'admin' | 'agent' | 'viewer';
  entitlements: {
    planId: string;
    planName: string;
    status: string;
    hasAccess: boolean;
    trialEndsAt: string | null;
    currentPeriodEnd: string | null;
    maxSeats: number;
    maxContacts: number;
  } | null;
  cancelAtPeriodEnd: boolean;
  hasPaidSubscription: boolean;
  usage: { seats: number; contacts: number };
  plans: Plan[];
  checkoutEnabled: boolean;
}

interface RazorpayResponse {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: 'payment.failed', cb: (resp: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

function loadCheckout(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('no window'));
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${CHECKOUT_SRC}"]`);
    const script = existing ?? document.createElement('script');
    script.addEventListener('load', () => resolve(), { once: true });
    script.addEventListener('error', () => reject(new Error('Checkout failed to load')), { once: true });
    if (!existing) {
      script.src = CHECKOUT_SRC;
      script.async = true;
      document.body.appendChild(script);
    }
  });
}

const formatPrice = (paise: number, currency: string) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(paise / 100);

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

function daysLeft(iso: string): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
}

function statusLine(data: BillingData): { label: string; tone: 'ok' | 'warn' | 'bad'; detail?: string } {
  const e = data.entitlements;
  if (!e) return { label: 'No plan', tone: 'warn' };
  if (e.status === 'trialing') {
    if (!e.hasAccess) return { label: 'Trial ended', tone: 'bad', detail: 'Choose a plan to keep using Varoflow.' };
    const d = e.trialEndsAt ? daysLeft(e.trialEndsAt) : 0;
    return {
      label: `Free trial · ${d} day${d === 1 ? '' : 's'} left`,
      tone: d <= 3 ? 'warn' : 'ok',
      detail: e.trialEndsAt ? `Trial ends ${formatDate(e.trialEndsAt)}.` : undefined,
    };
  }
  if (data.cancelAtPeriodEnd && e.currentPeriodEnd) {
    return { label: 'Cancels at period end', tone: 'warn', detail: `Access continues until ${formatDate(e.currentPeriodEnd)}.` };
  }
  switch (e.status) {
    case 'active':
    case 'authenticated':
      return {
        label: 'Active',
        tone: 'ok',
        detail: e.currentPeriodEnd ? `Renews ${formatDate(e.currentPeriodEnd)}.` : undefined,
      };
    case 'pending':
      return { label: 'Payment retrying', tone: 'warn', detail: 'Razorpay is retrying your last payment. Update your payment method if it keeps failing.' };
    case 'cancelled':
      return e.hasAccess && e.currentPeriodEnd
        ? { label: 'Cancelled', tone: 'warn', detail: `Access continues until ${formatDate(e.currentPeriodEnd)}.` }
        : { label: 'Cancelled', tone: 'bad', detail: 'Choose a plan to reactivate.' };
    case 'halted':
      return { label: 'Payment failed', tone: 'bad', detail: 'Payments failed repeatedly. Choose a plan to reactivate.' };
    default:
      return { label: e.hasAccess ? 'Active' : 'Inactive', tone: e.hasAccess ? 'ok' : 'bad' };
  }
}

function UsageBar({ label, used, max }: { label: string; used: number; max: number }) {
  const pct = Math.min(100, Math.round((used / Math.max(max, 1)) * 100));
  const tone = pct >= 100 ? 'bg-destructive' : pct >= 80 ? 'bg-amber-500' : 'bg-primary';
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium tabular-nums text-foreground">
          {used.toLocaleString('en-IN')} / {max.toLocaleString('en-IN')}
        </span>
      </div>
      <div
        className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label={label}
        aria-valuenow={used}
        aria-valuemin={0}
        aria-valuemax={max}
      >
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function BillingSettings() {
  const [data, setData] = useState<BillingData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch('/api/billing', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? 'Failed to load billing');
      setData(json as BillingData);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load billing');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const choosePlan = async (plan: Plan) => {
    setBusyPlan(plan.id);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: plan.id }),
      });
      const checkout = await res.json();
      if (!res.ok) throw new Error(checkout?.error ?? 'Could not start checkout');

      await loadCheckout();
      if (!window.Razorpay) throw new Error('Checkout failed to load');

      const rzp = new window.Razorpay({
        key: checkout.keyId,
        subscription_id: checkout.subscriptionId,
        name: checkout.name ?? BRAND.name,
        description: checkout.description,
        theme: { color: BRAND.primaryColor },
        handler: async (resp: RazorpayResponse) => {
          try {
            const v = await fetch('/api/billing/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(resp),
            });
            if (!v.ok) throw new Error('verify failed');
            toast.success(`You're on the ${plan.name} plan.`);
          } catch {
            toast.message('Payment received. Your plan will update within a minute.');
          } finally {
            setBusyPlan(null);
            void load();
          }
        },
        modal: { ondismiss: () => setBusyPlan(null) },
      });
      rzp.on('payment.failed', (resp) => {
        toast.error(resp.error?.description ?? 'Payment failed. Please try again.');
      });
      rzp.open();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not start checkout');
      setBusyPlan(null);
    }
  };

  const cancel = async () => {
    if (!window.confirm('Cancel your subscription? You keep access until the end of the current billing period.')) return;
    setCancelling(true);
    try {
      const res = await fetch('/api/billing/cancel', { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? 'Could not cancel');
      toast.success('Subscription will cancel at the end of the billing period.');
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel');
    } finally {
      setCancelling(false);
    }
  };

  if (loadError) {
    return (
      <div>
        <SettingsPanelHead title="Billing" />
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-6">
            <p className="text-sm text-destructive">{loadError}</p>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!data) {
    return (
      <div>
        <SettingsPanelHead title="Billing" />
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Loading billing…
        </div>
      </div>
    );
  }

  const isOwner = data.role === 'owner';
  const status = statusLine(data);
  const e = data.entitlements;
  const currentPlanId = e?.planId;
  const onPaidCurrent =
    data.hasPaidSubscription && e && ['active', 'authenticated', 'pending'].includes(e.status);
  const badgeClass =
    status.tone === 'ok'
      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
      : status.tone === 'warn'
        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
        : 'bg-destructive/15 text-destructive';

  return (
    <div>
      <SettingsPanelHead
        title="Billing"
        description={`Your plan, usage and payments. Prices are per month${BRAND.gstRegistered ? ' and exclude 18% GST' : ''}. WhatsApp conversation charges are billed by Meta directly to your WhatsApp Business Account.`}
      />

      <Card>
        <CardContent className="grid gap-6 py-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Current plan</p>
            <p className="mt-1 text-xl font-semibold text-foreground">{e?.planName ?? '—'}</p>
            <Badge className={`mt-2 border-0 ${badgeClass}`}>{status.label}</Badge>
            {status.detail ? <p className="mt-2 text-sm text-muted-foreground">{status.detail}</p> : null}
            {isOwner && onPaidCurrent && !data.cancelAtPeriodEnd ? (
              <Button
                variant="link"
                className="mt-2 h-auto px-0 text-sm text-muted-foreground"
                onClick={() => void cancel()}
                disabled={cancelling}
              >
                {cancelling ? 'Cancelling…' : 'Cancel subscription'}
              </Button>
            ) : null}
          </div>
          {e ? (
            <div className="flex flex-col justify-center gap-4">
              <UsageBar label="Team members (incl. pending invites)" used={data.usage.seats} max={e.maxSeats} />
              <UsageBar label="Contacts" used={data.usage.contacts} max={e.maxContacts} />
            </div>
          ) : null}
        </CardContent>
      </Card>

      {!isOwner ? (
        <p className="mt-4 text-sm text-muted-foreground">Only the account owner can change the plan.</p>
      ) : null}
      {isOwner && !data.checkoutEnabled ? (
        <p className="mt-4 text-sm text-muted-foreground">Online payments are not switched on yet. Contact {BRAND.supportEmail} to upgrade.</p>
      ) : null}

      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {data.plans.map((plan) => {
          const isCurrent = plan.id === currentPlanId && (onPaidCurrent || e?.status === 'trialing');
          const isPaidCurrent = plan.id === currentPlanId && onPaidCurrent;
          const features = [
            `${plan.max_seats} team members`,
            `${plan.max_contacts.toLocaleString('en-IN')} contacts`,
            'Shared inbox, pipelines and automations',
            plan.feature_broadcasts ? 'Broadcasts with templates' : null,
            plan.feature_ai ? 'AI reply assistant and knowledge base' : null,
            plan.feature_api ? 'REST API and webhooks' : null,
          ].filter((f): f is string => Boolean(f));

          return (
            <Card key={plan.id} className={isCurrent ? 'ring-2 ring-primary' : undefined}>
              <CardContent className="flex h-full flex-col py-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-foreground">{plan.name}</h3>
                  {isCurrent ? <Badge variant="secondary">{e?.status === 'trialing' ? 'Trial' : 'Current'}</Badge> : null}
                </div>
                {plan.description ? <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p> : null}
                <p className="mt-4">
                  <span className="text-2xl font-bold text-foreground">{formatPrice(plan.price_monthly, plan.currency)}</span>
                  <span className="text-sm text-muted-foreground"> / month{BRAND.gstRegistered ? ' + GST' : ''}</span>
                </p>
                <ul className="mt-4 flex-1 space-y-2 text-sm">
                  {features.map((f) => (
                    <li key={f} className="flex gap-2 text-foreground">
                      <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                      {f}
                    </li>
                  ))}
                </ul>
                {isOwner ? (
                  <Button
                    className="mt-5 w-full"
                    variant={isPaidCurrent ? 'outline' : 'default'}
                    disabled={isPaidCurrent || !plan.purchasable || !data.checkoutEnabled || busyPlan !== null}
                    onClick={() => void choosePlan(plan)}
                  >
                    {busyPlan === plan.id ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                    ) : isPaidCurrent ? (
                      'Current plan'
                    ) : !plan.purchasable ? (
                      'Coming soon'
                    ) : (
                      `Choose ${plan.name}`
                    )}
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
