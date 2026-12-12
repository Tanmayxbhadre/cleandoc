-- Run once in the intended Supabase database before deploying the Pages billing code.
-- Requires the existing users/subscriptions schema; does not change historical rows.
BEGIN;

CREATE TABLE IF NOT EXISTS public.cleandoc_razorpay_receipts (
  provider_payment_id text PRIMARY KEY,
  provider_order_id text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan text NOT NULL,
  amount integer NOT NULL CHECK (amount > 0),
  recorded_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cleandoc_razorpay_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.cleandoc_razorpay_receipts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.cleandoc_razorpay_receipts TO service_role;

CREATE OR REPLACE FUNCTION public.cleandoc_settle_razorpay_payment(
  p_user_id uuid, p_order_id text, p_payment_id text, p_plan text, p_amount integer
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_existing public.cleandoc_razorpay_receipts%ROWTYPE;
  v_now timestamptz;
  v_starts_at timestamptz;
  v_expires_at timestamptz;
  v_interval text;
  v_expected_amount integer;
  v_legacy_count integer;
BEGIN
  v_expected_amount := CASE p_plan
    WHEN 'pro_monthly' THEN 2900
    WHEN 'pro_yearly' THEN 19900
    WHEN 'pro_lifetime' THEN 49900
    ELSE NULL
  END;
  IF v_expected_amount IS NULL OR p_amount IS DISTINCT FROM v_expected_amount
     OR p_user_id IS NULL OR p_order_id IS NULL OR p_payment_id IS NULL
     OR p_order_id !~ '^order_[A-Za-z0-9]+$' OR p_payment_id !~ '^pay_[A-Za-z0-9]+$' THEN
    RETURN jsonb_build_object('status', 'conflict');
  END IF;

  -- Serialize settlement of a provider order and plan updates for this user.
  PERFORM pg_advisory_xact_lock(hashtextextended('cleandoc:razorpay:' || p_order_id, 0));
  SELECT * INTO v_user FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'unavailable');
  END IF;

  SELECT * INTO v_existing FROM public.cleandoc_razorpay_receipts
    WHERE provider_payment_id = p_payment_id OR provider_order_id = p_order_id
    LIMIT 1;
  IF FOUND THEN
    IF v_existing.provider_order_id IS DISTINCT FROM p_order_id
       OR v_existing.provider_payment_id IS DISTINCT FROM p_payment_id
       OR v_existing.user_id IS DISTINCT FROM p_user_id
       OR v_existing.plan IS DISTINCT FROM p_plan
       OR v_existing.amount IS DISTINCT FROM p_amount THEN
      RETURN jsonb_build_object('status', 'conflict');
    END IF;
    RETURN jsonb_build_object('status', 'confirmed', 'plan', coalesce(v_user.plan, 'free'),
      'expiresAt', v_user.subscription_end, 'replayed', true);
  END IF;

  -- A payment settled by the old app must never apply a second time after rollout.
  SELECT count(*) INTO v_legacy_count FROM public.subscriptions
    WHERE provider = 'razorpay' AND (provider_payment_id = p_payment_id OR provider_order_id = p_order_id);
  IF v_legacy_count > 0 THEN
    -- Allow historical duplicate rows only when every record matches the verified payment.
    IF EXISTS (
      SELECT 1 FROM public.subscriptions
      WHERE provider = 'razorpay' AND (provider_payment_id = p_payment_id OR provider_order_id = p_order_id)
        AND (user_id IS DISTINCT FROM p_user_id OR provider_order_id IS DISTINCT FROM p_order_id
          OR provider_payment_id IS DISTINCT FROM p_payment_id
          OR (CASE WHEN plan = 'pro' THEN 'pro_monthly' ELSE plan END) IS DISTINCT FROM p_plan
          OR amount IS DISTINCT FROM p_amount OR currency IS DISTINCT FROM 'INR')
    ) THEN
      RETURN jsonb_build_object('status', 'conflict');
    END IF;
  END IF;

  INSERT INTO public.cleandoc_razorpay_receipts (provider_payment_id, provider_order_id, user_id, plan, amount)
    VALUES (p_payment_id, p_order_id, p_user_id, p_plan, p_amount)
    ON CONFLICT DO NOTHING
    RETURNING * INTO v_existing;
  IF NOT FOUND THEN
    -- A concurrent settlement attempted to reuse one of the identifiers.
    RETURN jsonb_build_object('status', 'conflict');
  END IF;

  IF v_legacy_count > 0 THEN
    RETURN jsonb_build_object('status', 'confirmed', 'plan', coalesce(v_user.plan, 'free'),
      'expiresAt', v_user.subscription_end, 'replayed', true);
  END IF;

  -- Buying again must not downgrade or extend a lifetime entitlement.
  IF v_user.plan = 'pro_lifetime' AND v_user.subscription_status IN ('active', 'grace_period', 'cancelled') THEN
    RETURN jsonb_build_object('status', 'confirmed', 'plan', 'pro_lifetime',
      'expiresAt', v_user.subscription_end, 'replayed', false);
  END IF;

  v_now := clock_timestamp();
  v_starts_at := v_now;
  IF p_plan <> 'pro_lifetime' AND v_user.plan IN ('pro', 'pro_monthly', 'pro_yearly')
     AND v_user.subscription_status IN ('active', 'grace_period', 'cancelled')
     AND v_user.subscription_end > v_now THEN
    v_starts_at := v_user.subscription_end;
  END IF;
  IF p_plan = 'pro_monthly' THEN
    v_interval := 'monthly';
    v_expires_at := v_starts_at + interval '30 days';
  ELSIF p_plan = 'pro_yearly' THEN
    v_interval := 'yearly';
    v_expires_at := v_starts_at + interval '365 days';
  ELSE
    v_interval := 'lifetime';
    v_expires_at := NULL;
  END IF;

  INSERT INTO public.subscriptions (
    user_id, provider, provider_order_id, provider_payment_id, plan, status,
    amount, currency, billing_interval, started_at, expires_at, metadata, created_at, updated_at
  ) VALUES (
    p_user_id, 'razorpay', p_order_id, p_payment_id, p_plan, 'active',
    p_amount, 'INR', v_interval, v_now, v_expires_at,
    jsonb_build_object('verifiedVia', 'razorpay_capture'), v_now, v_now
  );

  UPDATE public.users SET
    plan = p_plan, subscription_status = 'active', subscription_id = p_order_id,
    subscription_start = v_now, subscription_end = v_expires_at,
    document_limit = 50, updated_at = v_now
  WHERE id = p_user_id;

  RETURN jsonb_build_object('status', 'confirmed', 'plan', p_plan,
    'expiresAt', v_expires_at, 'replayed', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.cleandoc_payment_ready()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
  SELECT to_regclass('public.cleandoc_razorpay_receipts') IS NOT NULL
    AND to_regprocedure('public.cleandoc_settle_razorpay_payment(uuid,text,text,text,integer)') IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION public.cleandoc_settle_razorpay_payment(uuid,text,text,text,integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cleandoc_payment_ready() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleandoc_settle_razorpay_payment(uuid,text,text,text,integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.cleandoc_payment_ready() TO service_role;

COMMIT;
