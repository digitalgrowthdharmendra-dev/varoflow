# Varoflow operations

Day-to-day running of app.varoflow.com: the operator console, uptime
monitoring and auth emails. Deployment itself is in `varoflow-deploy.md`.

## Operator console (`/admin`)

A read-mostly list of every workspace: owner email, plan, status, trial
or renewal date, members, contacts, WhatsApp connection and last message,
with totals for paying accounts, trials and MRR (what subscribers pay per month).

**Access.** Set `PLATFORM_ADMIN_EMAILS` on Hostinger to your login
email(s), comma separated, then redeploy. Only a *verified* login whose
email is listed gets in; everyone else gets a 404, so the page isn't
advertised. Empty or unset turns the console off.

**How it is secured.**
- Data comes from `platform_account_overview()` and
  `platform_extend_trial()` (migration 062). Both are `SECURITY DEFINER`
  and executable by `service_role` only, and CI asserts that no client
  role can call them.
- The app calls them with the service-role key, server-side, only
  after the allowlist check.

**Extending a trial.** Use the "Extend" control on a row (+7, +14 or
+30 days). It adds days from today, or from the current trial end if
that's later, and it reopens an expired trial. Accounts on a live paid
subscription are refused, because Razorpay owns those. Each change is
written to `billing_events` as `admin.trial_extended`, with your email,
for an audit trail:

```sql
select received_at, account_id, payload
from billing_events where event like 'admin.%' order by received_at desc;
```

## Uptime monitoring

`GET /api/health` (or `HEAD`) returns `200 {"status":"ok"}` when the app
can query the database within 3 seconds, and `503` otherwise. It is
public, uncached and reveals no error details.

Recommended setup with Better Stack Uptime (free tier):

1. Create a monitor for `https://app.varoflow.com/api/health`, checking
   every 3 minutes, set to alert when the status isn't 2xx.
2. Add a second keyword monitor for `https://varoflow.com/` (the
   marketing site).
3. Add email and phone/WhatsApp alerts for yourself, and optionally a
   public status page at `status.varoflow.com` (CNAME in Cloudflare,
   DNS only).
4. In Cloudflare, make sure no WAF or Bot Fight rule challenges
   `/api/health`. If one does, add a skip rule like the one for the
   WhatsApp webhook.

Errors inside the app go to Sentry (Phase 1). Together the two cover
"is it up" and "is it broken".

## Auth emails

Branded HTML for Supabase's confirm-signup, reset-password,
change-email, magic-link and invite emails is in `supabase/templates/`.
Paste each one into Supabase, Authentication, Emails, Templates, with the
subjects listed in `supabase/templates/README.md`. They are sent through
Resend SMTP (see the deploy runbook).

Team invitations are a separate email that the app sends, not Supabase.
