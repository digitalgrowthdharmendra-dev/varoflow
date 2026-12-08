-- ============================================================
-- 061 — Varoflow billing: plans, per-account subscriptions, limits
--
-- Model
--   * `plans` is the catalogue (price, Razorpay plan id, limits). It is
--     data, not code: change prices or limits with an UPDATE, no deploy.
--   * `account_subscriptions` holds one row per account. Every new
--     account starts a 14-day trial of the default plan (trigger below).
--     Rows are written ONLY by the server with the service role, from
--     verified Razorpay webhooks; members can read their own row.
--   * `billing_events` makes webhook handling idempotent (Razorpay
--     retries deliveries) and keeps an audit trail.
--   * `account_entitlements(account_id)` is the single source of truth
--     for "what may this account do right now". The app and the
--     contact-limit trigger both call it.
--
-- Limits enforced here (database): contact count for inserts made with a
-- user session. Inbound WhatsApp messages create contacts through the
-- service role and are never blocked, so a customer over the limit
-- still receives every message. Seats, API keys, AI and broadcasts are
-- enforced in the API routes through the same function.
-- ============================================================

-- ------------------------------------------------------------
-- Plans
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS plans (
  id                 TEXT PRIMARY KEY,                 -- 'starter', 'growth', 'pro'
  name               TEXT NOT NULL,
  description        TEXT,
  price_monthly      INTEGER NOT NULL CHECK (price_monthly >= 0), -- currency subunit (paise)
  currency           TEXT NOT NULL DEFAULT 'INR',
  razorpay_plan_id   TEXT UNIQUE,                      -- plan_XXXX from the Razorpay dashboard; NULL = not purchasable yet
  max_seats          INTEGER NOT NULL CHECK (max_seats > 0),
  max_contacts       INTEGER NOT NULL CHECK (max_contacts > 0),
  feature_broadcasts BOOLEAN NOT NULL DEFAULT TRUE,
  feature_ai         BOOLEAN NOT NULL DEFAULT FALSE,
  feature_api        BOOLEAN NOT NULL DEFAULT FALSE,
  is_default_trial   BOOLEAN NOT NULL DEFAULT FALSE,   -- plan new accounts trial
  is_active          BOOLEAN NOT NULL DEFAULT TRUE,    -- shown on the billing page
  sort_order         INTEGER NOT NULL DEFAULT 0,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- At most one trial plan.
CREATE UNIQUE INDEX IF NOT EXISTS idx_plans_one_default_trial
  ON plans (is_default_trial) WHERE is_default_trial;

ALTER TABLE plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "plans readable by signed-in users" ON plans;
CREATE POLICY "plans readable by signed-in users" ON plans
  FOR SELECT TO authenticated USING (TRUE);

DROP TRIGGER IF EXISTS set_updated_at ON plans;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON plans
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Launch catalogue. Prices are monthly, in paise (the full price while
-- Varoflow is not GST-registered; see docs/varoflow-billing.md).
-- Set razorpay_plan_id after creating matching plans in Razorpay.
INSERT INTO plans (id, name, description, price_monthly, max_seats, max_contacts,
                   feature_broadcasts, feature_ai, feature_api, is_default_trial, sort_order)
VALUES
  ('starter', 'Starter', 'For small teams getting started on WhatsApp.',
     99900, 3, 2000, TRUE, FALSE, FALSE, FALSE, 1),
  ('growth', 'Growth', 'AI replies, API access and room to grow.',
    249900, 10, 20000, TRUE, TRUE, TRUE, TRUE, 2),
  ('pro', 'Pro', 'For larger teams and high-volume broadcasting.',
    599900, 25, 100000, TRUE, TRUE, TRUE, FALSE, 3)
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------
-- Subscriptions
-- ------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'subscription_status_enum') THEN
    -- Mirrors Razorpay subscription states, plus 'trialing' for the
    -- no-card trial that exists only in Varoflow.
    CREATE TYPE subscription_status_enum AS ENUM (
      'trialing', 'created', 'authenticated', 'active', 'pending',
      'halted', 'paused', 'cancelled', 'completed', 'expired'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS account_subscriptions (
  account_id               UUID PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  plan_id                  TEXT NOT NULL REFERENCES plans(id),
  status                   subscription_status_enum NOT NULL DEFAULT 'trialing',
  trial_ends_at            TIMESTAMPTZ,
  current_period_end       TIMESTAMPTZ,
  cancel_at_period_end     BOOLEAN NOT NULL DEFAULT FALSE,
  razorpay_subscription_id TEXT UNIQUE,
  razorpay_customer_id     TEXT,
  -- Checkout started but not yet confirmed by Razorpay. On a plan
  -- change the old subscription keeps running until the new one is
  -- live, then the old one is cancelled.
  pending_plan_id                  TEXT REFERENCES plans(id),
  pending_razorpay_subscription_id TEXT UNIQUE,
  last_event_at            TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE account_subscriptions ENABLE ROW LEVEL SECURITY;

-- Read-only for members. No INSERT/UPDATE/DELETE policy: only the
-- service role (which bypasses RLS) writes here.
DROP POLICY IF EXISTS "members read own subscription" ON account_subscriptions;
CREATE POLICY "members read own subscription" ON account_subscriptions
  FOR SELECT TO authenticated USING (is_account_member(account_id, 'viewer'));

DROP TRIGGER IF EXISTS set_updated_at ON account_subscriptions;
CREATE TRIGGER set_updated_at BEFORE UPDATE ON account_subscriptions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ------------------------------------------------------------
-- Webhook idempotency / audit
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS billing_events (
  id          TEXT PRIMARY KEY,          -- x-razorpay-event-id
  event       TEXT NOT NULL,
  account_id  UUID REFERENCES accounts(id) ON DELETE SET NULL,
  payload     JSONB NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE billing_events ENABLE ROW LEVEL SECURITY;
-- No policies: service role only.

-- ------------------------------------------------------------
-- New accounts start a trial
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.start_account_trial()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  trial_plan TEXT;
BEGIN
  SELECT id INTO trial_plan FROM plans WHERE is_default_trial LIMIT 1;
  IF trial_plan IS NULL THEN
    SELECT id INTO trial_plan FROM plans WHERE is_active ORDER BY sort_order LIMIT 1;
  END IF;
  IF trial_plan IS NOT NULL THEN
    INSERT INTO account_subscriptions (account_id, plan_id, status, trial_ends_at)
    VALUES (NEW.id, trial_plan, 'trialing', NOW() + INTERVAL '14 days')
    ON CONFLICT (account_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

ALTER FUNCTION public.start_account_trial() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.start_account_trial() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS accounts_start_trial ON accounts;
CREATE TRIGGER accounts_start_trial
  AFTER INSERT ON accounts
  FOR EACH ROW EXECUTE FUNCTION public.start_account_trial();

-- Backfill accounts that existed before billing.
INSERT INTO account_subscriptions (account_id, plan_id, status, trial_ends_at)
SELECT a.id, p.id, 'trialing', NOW() + INTERVAL '14 days'
FROM accounts a
CROSS JOIN LATERAL (
  SELECT id FROM plans WHERE is_default_trial LIMIT 1
) p
ON CONFLICT (account_id) DO NOTHING;

-- ------------------------------------------------------------
-- Entitlements
-- ------------------------------------------------------------
-- has_access: trial still running, or a paid state Razorpay is still
-- collecting for ('pending' = payment retrying; access kept meanwhile).
-- 'cancelled' keeps access until the paid period ends.
CREATE OR REPLACE FUNCTION public.account_entitlements(target_account_id UUID)
RETURNS TABLE (
  plan_id            TEXT,
  plan_name          TEXT,
  status             subscription_status_enum,
  has_access         BOOLEAN,
  trial_ends_at      TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  max_seats          INTEGER,
  max_contacts       INTEGER,
  feature_broadcasts BOOLEAN,
  feature_ai         BOOLEAN,
  feature_api        BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id,
    p.name,
    s.status,
    CASE
      WHEN s.status = 'trialing'  THEN s.trial_ends_at IS NOT NULL AND s.trial_ends_at > NOW()
      WHEN s.status IN ('active', 'authenticated', 'pending') THEN TRUE
      WHEN s.status = 'cancelled' THEN s.current_period_end IS NOT NULL AND s.current_period_end > NOW()
      ELSE FALSE
    END,
    s.trial_ends_at,
    s.current_period_end,
    p.max_seats,
    p.max_contacts,
    p.feature_broadcasts,
    p.feature_ai,
    p.feature_api
  FROM account_subscriptions s
  JOIN plans p ON p.id = s.plan_id
  WHERE s.account_id = target_account_id
    AND (
      -- Callers with a user session may only read their own account.
      auth.uid() IS NULL
      OR is_account_member(target_account_id, 'viewer')
    );
$$;

ALTER FUNCTION public.account_entitlements(UUID) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.account_entitlements(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.account_entitlements(UUID) TO authenticated, service_role;

-- ------------------------------------------------------------
-- Contact limit (user-session inserts only)
-- ------------------------------------------------------------
-- Statement-level with a transition table so a 2,000-row CSV import
-- costs one count per account, not one per row. Raising rolls the
-- whole statement back, so an import never half-lands over the limit.
CREATE OR REPLACE FUNCTION public.enforce_contact_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
  ent RECORD;
  total INTEGER;
BEGIN
  -- Service-role writes (inbound webhook, automations, public API with
  -- its own check) are never blocked here.
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;

  FOR r IN SELECT DISTINCT account_id FROM new_contacts WHERE account_id IS NOT NULL LOOP
    SELECT * INTO ent FROM account_entitlements(r.account_id);
    IF NOT FOUND THEN
      CONTINUE; -- no subscription row: never block (defensive)
    END IF;
    IF NOT ent.has_access THEN
      RAISE EXCEPTION 'Your Varoflow subscription is inactive. Renew it in Settings → Billing to add contacts.'
        USING ERRCODE = 'P0001', HINT = 'plan_inactive';
    END IF;
    SELECT COUNT(*) INTO total FROM contacts WHERE account_id = r.account_id;
    IF total > ent.max_contacts THEN
      RAISE EXCEPTION 'Your % plan allows up to % contacts. Upgrade in Settings → Billing to add more.',
        ent.plan_name, ent.max_contacts
        USING ERRCODE = 'P0001', HINT = 'plan_limit_contacts';
    END IF;
  END LOOP;
  RETURN NULL;
END;
$$;

ALTER FUNCTION public.enforce_contact_limit() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enforce_contact_limit() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS contacts_enforce_plan_limit ON contacts;
CREATE TRIGGER contacts_enforce_plan_limit
  AFTER INSERT ON contacts
  REFERENCING NEW TABLE AS new_contacts
  FOR EACH STATEMENT EXECUTE FUNCTION public.enforce_contact_limit();

-- ------------------------------------------------------------
-- Never silently delete an account that Razorpay is still billing
-- ------------------------------------------------------------
-- `account_subscriptions` is not domain data: every account gets a
-- trial row, so redeem_invitation (which deletes an invitee's empty
-- solo account) must not count it. But an account with a live paid
-- subscription must not vanish while Razorpay keeps charging: refuse
-- the delete until the subscription is cancelled.
CREATE OR REPLACE FUNCTION public.prevent_billed_account_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM account_subscriptions
    WHERE account_id = OLD.id
      AND razorpay_subscription_id IS NOT NULL
      AND status IN ('active', 'authenticated', 'pending')
  ) THEN
    RAISE EXCEPTION 'This account has an active paid subscription. Cancel it in Settings → Billing first.'
      USING ERRCODE = 'P0001', HINT = 'billing_active';
  END IF;
  RETURN OLD;
END;
$$;

ALTER FUNCTION public.prevent_billed_account_delete() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.prevent_billed_account_delete() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS accounts_prevent_billed_delete ON accounts;
CREATE TRIGGER accounts_prevent_billed_delete
  BEFORE DELETE ON accounts
  FOR EACH ROW EXECUTE FUNCTION public.prevent_billed_account_delete();
