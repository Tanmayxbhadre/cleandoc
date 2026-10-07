-- ============================================================
-- CleanDoc Freemium & Payment System Migration
-- Run this in Supabase Dashboard → SQL Editor → New Query
-- Safe to run multiple times (idempotent with IF NOT EXISTS)
-- ============================================================

-- 1. Extend public.users table with plan & usage metadata
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS plan VARCHAR(32) DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS subscription_status VARCHAR(32) DEFAULT 'inactive',
  ADD COLUMN IF NOT EXISTS subscription_id VARCHAR(255),
  ADD COLUMN IF NOT EXISTS payment_customer_id VARCHAR(255),
  ADD COLUMN IF NOT EXISTS subscription_start TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS subscription_end TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS document_limit INT DEFAULT 15,
  ADD COLUMN IF NOT EXISTS ai_usage_count INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ai_usage_reset TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Promote all current existing users to Pro Lifetime Plan (50 documents limit)
UPDATE public.users 
SET plan = 'pro_lifetime', 
    subscription_status = 'active',
    subscription_id = 'founder_lifetime_' || gen_random_uuid()::text,
    subscription_start = NOW(),
    subscription_end = NOW() + INTERVAL '100 years',
    document_limit = 50,
    updated_at = NOW();

-- 2. Subscriptions Table
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  provider VARCHAR(64) NOT NULL DEFAULT 'razorpay', -- 'razorpay', 'cashfree', 'stripe', 'test'
  provider_customer_id VARCHAR(255),
  provider_subscription_id VARCHAR(255),
  provider_order_id VARCHAR(255),
  provider_payment_id VARCHAR(255),
  plan VARCHAR(32) NOT NULL DEFAULT 'pro',
  status VARCHAR(32) NOT NULL DEFAULT 'active', -- 'active', 'cancelled', 'expired', 'pending', 'failed'
  amount INT NOT NULL DEFAULT 4900, -- in paise/cents (4900 = ₹49)
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  billing_interval VARCHAR(20) NOT NULL DEFAULT 'monthly', -- 'monthly', 'yearly'
  started_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON public.subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON public.subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_provider_sub ON public.subscriptions(provider_subscription_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_provider_order ON public.subscriptions(provider_order_id);

-- 3. Webhook & Payment Events Table (For Idempotency & Audit Trail)
CREATE TABLE IF NOT EXISTS public.payment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id VARCHAR(255) UNIQUE NOT NULL, -- Provider event id to prevent replay
  provider VARCHAR(64) NOT NULL,
  event_type VARCHAR(128) NOT NULL,
  user_id UUID,
  payload JSONB NOT NULL,
  processed BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_events_event_id ON public.payment_events(event_id);
CREATE INDEX IF NOT EXISTS idx_payment_events_user_id ON public.payment_events(user_id);

-- 4. Row Level Security (RLS) Policies
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist to allow clean migration
DROP POLICY IF EXISTS "Users can read own subscriptions" ON public.subscriptions;
DROP POLICY IF EXISTS "Deny user direct insert on subscriptions" ON public.subscriptions;
DROP POLICY IF EXISTS "Deny user direct update on subscriptions" ON public.subscriptions;
DROP POLICY IF EXISTS "Deny user direct delete on subscriptions" ON public.subscriptions;

-- Subscriptions RLS: Users can only read their own subscription data
CREATE POLICY "Users can read own subscriptions"
  ON public.subscriptions
  FOR SELECT
  USING (auth.uid() = user_id);

-- Prevent client-side modification of subscriptions (All updates must go through server service-role)
-- No INSERT/UPDATE/DELETE policies are granted to authenticated/anon roles on subscriptions.
-- Service role bypasses RLS automatically.

-- 5. Helper Function: Recalculate User Storage Usage
CREATE OR REPLACE FUNCTION public.get_user_storage_bytes(target_user_id TEXT)
RETURNS BIGINT AS $$
  SELECT COALESCE(SUM(file_size), 0)::BIGINT
  FROM public.uploaded_documents
  WHERE user_id::text = target_user_id::text;
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

-- 6. Helper Function: Count User Documents
CREATE OR REPLACE FUNCTION public.get_user_document_count(target_user_id TEXT)
RETURNS INT AS $$
  SELECT COUNT(*)::INT
  FROM public.uploaded_documents
  WHERE user_id::text = target_user_id::text;
$$ LANGUAGE SQL STABLE SECURITY DEFINER;
