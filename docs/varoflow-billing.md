# Varoflow billing (Razorpay Subscriptions)

## How it works

- Every new account gets a **14-day free trial** of the default trial plan (Growth), no card needed.
- Plans live in the `plans` table: price, limits and features are data. Change them with SQL, no deploy.
- The owner picks a plan in **Settings → Billing**. The app creates a Razorpay subscription and opens Razorpay Checkout (UPI Autopay, cards, e-mandates).
- After payment, `/api/billing/verify` checks Razorpay's signature and switches the plan at once. The webhook `/api/billing/webhook` confirms it and keeps the status in sync (renewals, failed payments, cancellations).
- Changing plan creates a new subscription; the old one is cancelled once the new one is live.
- Cancelling keeps access until the end of the paid period.
- WhatsApp conversation charges are not billed by Varoflow: Meta bills each customer's WhatsApp Business Account directly.

## What each plan state allows

| State | Access |
| --- | --- |
| `trialing`, trial not ended | Full plan |
| `active`, `authenticated` | Full plan |
| `pending` (Razorpay retrying a failed charge) | Full plan, while Razorpay retries |
| `cancelled` before period end | Full plan until `current_period_end` |
| trial ended, `halted`, `cancelled` after period end, `expired`, `completed` | Locked: no new contacts, invites, API keys, AI setup, broadcasts or public API. Inbox, replies and incoming messages keep working |

## Limits and where they are enforced

| Limit | Enforced in |
| --- | --- |
| Contacts | Database trigger `contacts_enforce_plan_limit` (dashboard adds and CSV imports). Incoming WhatsApp messages always create contacts |
| Team members (members + pending invites) | `POST /api/account/invitations` |
| API access | `POST /api/account/api-keys` and every `/api/v1` call (402 `payment_required`) |
| AI assistant | `POST /api/ai/config` |
| Broadcasts | `POST /api/whatsapp/broadcast` |

Every check fails open: if the billing lookup itself errors, the action is allowed and the error is logged, so a billing outage never stops the CRM.

Known gap: contacts created through the public API (`POST /api/v1/contacts`) are not counted against the limit yet. Only Growth and Pro include the API.

## One-time setup (Razorpay Dashboard)

1. Complete KYC and enable **Subscriptions**.
2. **Subscriptions → Plans → Create plan** for each paid plan: monthly, amount matching `plans.price_monthly`, INR. Copy each `plan_…` id.
3. Link them:
   ```sql
   update plans set razorpay_plan_id = 'plan_XXXX' where id = 'starter';
   update plans set razorpay_plan_id = 'plan_YYYY' where id = 'growth';
   update plans set razorpay_plan_id = 'plan_ZZZZ' where id = 'pro';
   ```
   A plan without a `razorpay_plan_id` shows as "Coming soon".
4. **Settings → API Keys**: generate keys; set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` on Hostinger.
5. **Settings → Webhooks → Add**: URL `https://app.varoflow.com/api/billing/webhook`, a strong secret (set the same value as `RAZORPAY_WEBHOOK_SECRET`), events: all `subscription.*`.
6. Cloudflare: add `/api/billing/webhook` to the WAF skip rule next to the WhatsApp webhook.
7. Test end to end with `rzp_test_` keys and Razorpay test plans before switching to live keys and live plan ids.

## Changing prices or limits

```sql
update plans set price_monthly = 149900 where id = 'starter';   -- ₹1,499 (amounts in paise)
update plans set max_contacts = 5000 where id = 'starter';
```

A price change also needs a new Razorpay plan (Razorpay plans are immutable): create it, then update `razorpay_plan_id`. Existing subscribers stay on their old price until they change plan.

## GST

Varoflow launches unregistered for GST, which is allowed while turnover
from services stays under ₹20 lakh a year (₹10 lakh in special-category
states), including sales to customers in other states. In that mode the
plan price is the whole price: Razorpay plans use the same amount as
`plans.price_monthly`, and no "+ GST" is shown in the app or on
varoflow.com.

After registering:

1. Set `NEXT_PUBLIC_GST_REGISTERED=true` on Hostinger and redeploy. The
   billing page then shows "+ GST".
2. On the marketing site set `GST_REGISTERED = true` and `GSTIN` in
   `marketing/src/lib/site.ts`.
3. Create new Razorpay plans whose amount includes 18% GST (for example
   ₹999 becomes ₹1,178.82), point `plans.razorpay_plan_id` at them, and
   turn on GST invoices in Razorpay with your GSTIN. Existing subscribers
   stay on their old plan until they change plan; tell them before you
   move them.

Track turnover monthly: registration is due within 30 days of crossing
the threshold.
