# Varoflow production deploy runbook

Target layout:

| Host | Serves | Cloudflare proxy |
| --- | --- | --- |
| `varoflow.com`, `www.varoflow.com` | Marketing site (Phase 4) | Proxied (orange) |
| `app.varoflow.com` | This app (CRM) on Hostinger managed Node.js | Proxied (orange), after SSL is issued |
| Resend records (`send.`, `resend._domainkey`, MX/TXT) | Transactional email | DNS only (grey), always |

Order matters: Cloudflare → Supabase → Resend → Hostinger → Meta → cron → smoke test.

## 1. Cloudflare (DNS, SSL, proxy)

You do (needs your registrar login):

1. dash.cloudflare.com → **Add a domain** → `varoflow.com` → **Free** plan. Review the imported records.
2. At the registrar: turn **DNSSEC off**, then replace the nameservers with the two Cloudflare shows. Wait until Cloudflare says **Active** (usually 1–24 h).
3. After Active, you can turn DNSSEC back on from Cloudflare (DNS → Settings) and paste the DS record at the registrar.

Settings once Active:

- **SSL/TLS → Overview:** `Full (strict)`. Never `Flexible` (causes redirect loops and plain-HTTP to origin).
- **SSL/TLS → Edge Certificates:** Always Use HTTPS on, Minimum TLS 1.2, Automatic HTTPS Rewrites on. Leave Cloudflare HSTS off; the app already sends HSTS.
- **Speed → Optimization:** Rocket Loader **off** (breaks Next.js hydration). Leave Early Hints off.
- **Caching:** Standard level. Do not add "Cache Everything" rules for `app.varoflow.com`; the app sends `private, no-store` on pages and `no-store` on `/api`, and Cloudflare respects that.
- **Security → WAF → Custom rules → Create rule** "Allow Meta webhook":
  - When: `(http.host eq "app.varoflow.com" and starts_with(http.request.uri.path, "/api/whatsapp/webhook"))`
  - Action: **Skip** → all remaining custom rules, rate limiting rules, managed rules, Super Bot Fight Mode / Bot Fight Mode, and browser integrity check.
  - Do the same for `/api/v1/` (customers' server-to-server API calls), `/api/automations/cron` (the Supabase cron ping) and `/api/billing/webhook` (Razorpay).
  - Without this, Bot Fight Mode can challenge Meta's POSTs and inbound WhatsApp messages stop arriving with no error in the app.
- **Network:** WebSockets on (default). Realtime goes to `*.supabase.co`, not through Cloudflare, but keep it on.

DNS records for the app (values come from Hostinger in step 4):

- `app` → `A` (or `CNAME`) to the Hostinger target, **DNS only (grey)** first.
- After Hostinger shows the SSL certificate as active, switch `app` to **Proxied (orange)**. Renewals keep working through the proxy.

## 2. Supabase

1. Create the project on the **Pro** plan, region **ap-south-1 (Mumbai)** for India-first.
2. Run every migration in `supabase/migrations` in order (Supabase CLI `supabase db push`, or the SQL editor). CI's `supabase/ci/verify-schema.sql` can be run afterwards to confirm the schema.
3. Authentication → URL Configuration:
   - Site URL: `https://app.varoflow.com`
   - Redirect URLs: `https://app.varoflow.com/**`
4. Authentication → Emails → SMTP: plug in Resend (step 3). Then paste the branded templates from `supabase/templates/` (subjects listed in its README).
5. Copy `URL`, `anon` key and `service_role` key into the Hostinger env vars.

## 3. Resend (email)

1. Add domain `varoflow.com` (or `mail.varoflow.com`) in Resend.
2. Add its SPF, DKIM and MX/return-path records in Cloudflare as **DNS only**. Add a DMARC record: `_dmarc` TXT `v=DMARC1; p=none; rua=mailto:dmarc@varoflow.com` (tighten to `quarantine` after a few weeks of clean reports).
3. Create an API key and use it as the SMTP password in Supabase: host `smtp.resend.com`, port `465`, user `resend`, sender `Varoflow <no-reply@varoflow.com>`.

## 4. Hostinger (app)

1. Web apps / Node.js → **Create app** → connect GitHub repo `digitalgrowthdharmendra-dev/varoflow`, branch `main`.
2. Node.js **22.x**. Build: `npm ci && npm run build`. Start: `npm run start`.
3. Domain: `app.varoflow.com`. Hostinger shows the DNS target; add it in Cloudflare (grey cloud), wait for SSL, then switch to orange.
4. Environment variables (production):

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (secret) |
| `ENCRYPTION_KEY` | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Save a copy in your password manager. Changing it later disconnects every customer's WhatsApp |
| `META_APP_SECRET` | Meta App → Settings → Basic |
| `META_APP_ID` | Meta App → Settings → Basic |
| `NEXT_PUBLIC_SITE_URL` | `https://app.varoflow.com` |
| `ALLOWED_INVITE_HOSTS` | `app.varoflow.com` |
| `AUTOMATION_CRON_SECRET` | `openssl rand -hex 32` |
| `META_WEBHOOK_VERIFY_TOKEN` | `openssl rand -hex 32`; the same string goes in Meta's webhook Verify token |
| `NEXT_PUBLIC_APP_LOCALE` | `en` |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Razorpay Dashboard; see `docs/varoflow-billing.md` |
| `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ENVIRONMENT=production` | From Sentry project (optional until Sentry is set up) |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | Optional, for readable stack traces |
| `PLATFORM_ADMIN_EMAILS` | Your own login email(s), comma separated; opens `/admin`. See `docs/varoflow-ops.md` |

`NEXT_PUBLIC_*` values are baked in at build time: redeploy after changing them.

## 5. Meta (WhatsApp webhook)

1. Meta App → WhatsApp → Configuration → Webhook:
   - Callback URL: `https://app.varoflow.com/api/whatsapp/webhook`
   - Verify token: the value of `META_WEBHOOK_VERIFY_TOKEN` (`openssl rand -hex 32`, set it in Hostinger first). Customers who connect through Embedded Signup never type a verify token, so this platform token is what verifies the webhook.
   - Subscribe to `messages`, `message_template_status_update`, `message_template_quality_update` and `message_template_components_update`. The last three keep template approval, quality and Meta's edits in sync without a manual "Sync from Meta".
2. App Settings → Basic: Privacy Policy URL `https://varoflow.com/privacy`, Terms URL `https://varoflow.com/terms`, Data deletion URL `https://varoflow.com/data-deletion` (live after Phase 4).

## 6. Automation cron

Run `ops/supabase-cron.sql` once in the Supabase SQL editor, replacing the placeholder with `AUTOMATION_CRON_SECRET`. Check with the queries at the bottom of that file; a 200 response every minute means Wait steps will run.

## 7. Smoke test (go/no-go)

- [ ] `https://app.varoflow.com` loads over HTTPS with a valid certificate, title says Varoflow.
- [ ] Sign up with a new email; confirmation email arrives from `no-reply@varoflow.com` and the link returns to `app.varoflow.com`.
- [ ] Invite a teammate; the invite link uses `app.varoflow.com`.
- [ ] Connect the test WhatsApp number in Settings → WhatsApp; status shows Registered.
- [ ] Send a WhatsApp message to the number; it appears in the inbox within seconds (proves the Cloudflare WAF skip rule works).
- [ ] Reply from the inbox; it arrives on the phone.
- [ ] An automation with a 1-minute Wait step completes (proves the cron).
- [ ] Trigger a test error; it shows in Sentry with no message body or phone number attached.
- [ ] `https://app.varoflow.com/api/health` returns `{"status":"ok"}` and the uptime monitor is green.
- [ ] `/admin` shows your test workspace when logged in as a listed admin, and a 404 for any other user.

## Pulling upstream wacrm updates

```bash
git fetch upstream
git merge upstream/main   # resolve conflicts, run typecheck + tests, then push
```

Varoflow-specific code lives in new files where possible (`src/config/brand.ts`, `ops/`, `sentry.*.config.ts`, `docs/varoflow-*.md`) to keep merges small.

## 8. WhatsApp Embedded Signup (after Meta Tech Provider approval)

Lets customers connect their number with "Continue with Facebook" in Settings → WhatsApp instead of pasting IDs and tokens.

1. App Dashboard → **Facebook Login for Business → Settings → Client OAuth settings**: turn on Client OAuth login, Web OAuth login, Enforce HTTPS, Embedded Browser OAuth Login, Strict Mode and Login with the JavaScript SDK. Add `app.varoflow.com` to **Allowed domains** and `https://app.varoflow.com/` to **Valid OAuth redirect URIs**.
2. **Facebook Login for Business → Configurations → Create from template** → "WhatsApp Embedded Signup Configuration With 60 Expiration Token". Select only WhatsApp accounts as assets. Copy the configuration ID.
3. WhatsApp → Configuration → Webhook fields: also subscribe to `account_update`.
4. Hostinger env: `NEXT_PUBLIC_META_APP_ID` (= `META_APP_ID`) and `NEXT_PUBLIC_META_ES_CONFIG_ID`. Redeploy (public values are baked in at build).
5. Test with a fresh account: the flow should end with "WhatsApp connected", a two-step PIN shown once, and status Registered.

What happens on the server: the one-time code is exchanged for the customer's business token (`/oauth/access_token`), then the same connect logic as the manual form verifies the number, registers it with a random 6-digit PIN and subscribes the WABA to the app. Customers add their own payment method in WhatsApp Manager; Meta bills them directly.

## Preview deployments (Vercel)

Before launch, Vercel builds a preview of every pushed branch, so PRs can
be clicked through without touching production. The preview uses its own
Supabase project (`varoflow-preview`, Mumbai) and these Vercel variables:
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_KEY` (preview-only),
`META_APP_SECRET` (placeholder), `PLATFORM_ADMIN_EMAILS`,
`NEXT_PUBLIC_APP_LOCALE`. WhatsApp, Razorpay and emails are not wired up
in the preview. Production still runs on Hostinger as described above.

Each variable must be enabled for the **Preview** environment, not only
Production. `NEXT_PUBLIC_*` values are inlined at build time, so after
adding or changing one, push to the branch (or redeploy that branch's
deployment) to rebuild. A preview built without them builds fine but
answers every page with `500 MIDDLEWARE_INVOCATION_FAILED`, and the build
log prints a `[varoflow] … is not set for this build` warning.

Paste each value into its own variable. A whole `.env` block pasted into
one value (for example `SUPABASE_SERVICE_ROLE_KEY`) makes every server-side
database call fail with `Headers.set: … is an invalid header value`, which
`/api/health` reports as `database: fail`.
