# Varoflow marketing site

The public site at **varoflow.com**: home, pricing, and the legal pages that
Razorpay KYC and Meta App Review need. It is a separate Next.js app,
exported as static HTML, so it has no server and costs nothing to host.
The CRM app itself runs at app.varoflow.com from the repo root.

## Local

```bash
cd marketing
npm ci
npm run dev      # http://localhost:3000
npm run build    # writes ./out
```

## Deploy on Cloudflare Pages (free)

1. Cloudflare dashboard, Workers & Pages, Create, Pages, connect the
   `varoflow` GitHub repo.
2. Production branch `main`. Framework preset: None.
3. Build command: `cd marketing && npm ci && npm run build`
4. Build output directory: `marketing/out`
5. Environment variable: `NODE_VERSION` = `22`
6. Custom domains: add `varoflow.com` and `www.varoflow.com`. Then add a
   Bulk Redirect (or a Redirect Rule) from `www` to the apex.
7. Optional: under Settings, Builds, set a build watch path of
   `marketing/*` so app-only commits do not rebuild the site.

`public/_headers` sets security headers and long caching for hashed
assets; Cloudflare Pages applies it automatically.

## Before launch

Edit `src/lib/site.ts`:

- `address`, `phone`: your business address and support number. `legalName` is set for a sole proprietor; change it once a company is registered.
- `gstRegistered` / `gstin`: leave off until GST-registered, then switch on together with the app's `NEXT_PUBLIC_GST_REGISTERED`.
  Razorpay checks that these appear on Terms, Refund and Contact.
- Plan prices and limits must match the `plans` table in the app
  (`supabase/migrations/061_billing.sql`).

Also replace `[City]` in Terms (jurisdiction) and the Grievance Officer
name in Privacy. Have a lawyer review the legal pages: they are a
sensible starting draft, not legal advice.

URLs to give Meta App Review: privacy `https://varoflow.com/privacy/`,
terms `https://varoflow.com/terms/`, data deletion
`https://varoflow.com/data-deletion/`.
