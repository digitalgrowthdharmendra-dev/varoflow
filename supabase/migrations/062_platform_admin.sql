-- ============================================================
-- 062: platform (super-admin) helpers for the Varoflow operator.
--
-- Both functions are SECURITY DEFINER and executable by service_role
-- ONLY. The app calls them from /admin and /api/admin/* after checking
-- the caller's email against PLATFORM_ADMIN_EMAILS; no client role can
-- reach them, so a customer session can never list other accounts.
-- ============================================================

-- One row per account with what an operator needs at a glance.
-- Correlated counts are fine at launch scale (hundreds of accounts);
-- every subquery is served by an account_id index from 017.
CREATE OR REPLACE FUNCTION public.platform_account_overview()
RETURNS TABLE (
  account_id          UUID,
  account_name        TEXT,
  owner_email         TEXT,
  created_at          TIMESTAMPTZ,
  plan_id             TEXT,
  status              subscription_status_enum,
  trial_ends_at       TIMESTAMPTZ,
  current_period_end  TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN,
  members             BIGINT,
  contacts            BIGINT,
  whatsapp_connected  BOOLEAN,
  last_message_at     TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    a.id,
    a.name,
    (SELECT p.email FROM profiles p WHERE p.user_id = a.owner_user_id LIMIT 1),
    a.created_at,
    s.plan_id,
    s.status,
    s.trial_ends_at,
    s.current_period_end,
    COALESCE(s.cancel_at_period_end, FALSE),
    (SELECT COUNT(*) FROM profiles p WHERE p.account_id = a.id),
    (SELECT COUNT(*) FROM contacts c WHERE c.account_id = a.id),
    EXISTS (SELECT 1 FROM whatsapp_config w WHERE w.account_id = a.id AND w.status = 'connected'),
    (SELECT MAX(cv.last_message_at) FROM conversations cv WHERE cv.account_id = a.id)
  FROM accounts a
  LEFT JOIN account_subscriptions s ON s.account_id = a.id
  ORDER BY a.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.platform_account_overview() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.platform_account_overview() TO service_role;

-- Extend (or restart) a trial. Refuses accounts on a live paid
-- subscription, because Razorpay is the source of truth for those and a
-- webhook would overwrite the change anyway.
CREATE OR REPLACE FUNCTION public.platform_extend_trial(
  p_account_id UUID,
  p_days       INTEGER,
  p_plan_id    TEXT DEFAULT NULL
)
RETURNS account_subscriptions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row account_subscriptions;
BEGIN
  IF p_days IS NULL OR p_days < 1 OR p_days > 90 THEN
    RAISE EXCEPTION 'p_days must be between 1 and 90' USING ERRCODE = '22023';
  END IF;

  IF p_plan_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM plans WHERE id = p_plan_id AND is_active) THEN
    RAISE EXCEPTION 'unknown or inactive plan %', p_plan_id USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_row FROM account_subscriptions WHERE account_id = p_account_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'no subscription row for account %', p_account_id USING ERRCODE = 'P0002';
  END IF;

  IF v_row.status IN ('active', 'authenticated', 'pending') THEN
    RAISE EXCEPTION 'account has a live paid subscription' USING ERRCODE = '55000', HINT = 'paid_subscription';
  END IF;

  UPDATE account_subscriptions
     SET status        = 'trialing',
         plan_id       = COALESCE(p_plan_id, plan_id),
         trial_ends_at = GREATEST(NOW(), COALESCE(trial_ends_at, NOW())) + make_interval(days => p_days),
         updated_at    = NOW()
   WHERE account_id = p_account_id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.platform_extend_trial(UUID, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.platform_extend_trial(UUID, INTEGER, TEXT) TO service_role;
