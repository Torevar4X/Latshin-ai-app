-- ============================================================================
-- LATSHIN AI — REAL ACCOUNTS (Supabase Auth) + SERVER WALLET + TOP-UP REQUESTS
-- Run in Supabase → SQL Editor → New query → Run.
--
-- * profiles          one row per auth user (balance + free allowance live here)
-- * wallet_ledger     every balance change (top-up, admin adjustment, usage, refund)
-- * topup_requests    user-submitted payments waiting for admin approval
-- * RPCs              atomic, row-locked balance operations (service role only)
-- ============================================================================

-- 1. Profiles -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  display_name TEXT,
  avatar_id TEXT DEFAULT 'avatar-1',
  balance_cents INTEGER NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
  free_messages_remaining INTEGER NOT NULL DEFAULT 30 CHECK (free_messages_remaining >= 0),
  free_images_remaining INTEGER NOT NULL DEFAULT 3 CHECK (free_images_remaining >= 0),
  is_banned BOOLEAN NOT NULL DEFAULT FALSE,
  ban_reason TEXT,
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  admin_notes TEXT,
  messages_used INTEGER NOT NULL DEFAULT 0,
  images_generated INTEGER NOT NULL DEFAULT 0,
  videos_generated INTEGER NOT NULL DEFAULT 0,
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX IF NOT EXISTS idx_profiles_created ON public.profiles(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(lower(email));

-- Create a profile automatically for every new sign-up
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_on_auth_user_created ON auth.users;
CREATE TRIGGER trg_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Backfill profiles for users that already exist
INSERT INTO public.profiles (id, email, display_name)
SELECT u.id, u.email, split_part(u.email, '@', 1) FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- 2. Wallet ledger --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wallet_ledger (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  delta_cents INTEGER NOT NULL,
  balance_after_cents INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('topup', 'admin_adjustment', 'image', 'video', 'refund', 'promo')),
  description TEXT,
  actor TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user ON public.wallet_ledger(user_id, created_at DESC);

-- 3. Top-up requests -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.topup_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0 AND amount_cents <= 100000),
  payment_method_id TEXT,
  payment_method_name TEXT,
  reference_code TEXT,
  details JSONB,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_note TEXT,
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX IF NOT EXISTS idx_topups_status ON public.topup_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_topups_user ON public.topup_requests(user_id, created_at DESC);

-- 4. Row level security: users may READ their own rows; all writes go through the API
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topup_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own profile" ON public.profiles;
CREATE POLICY "own profile" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
DROP POLICY IF EXISTS "own ledger" ON public.wallet_ledger;
CREATE POLICY "own ledger" ON public.wallet_ledger FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS "own topups" ON public.topup_requests;
CREATE POLICY "own topups" ON public.topup_requests FOR SELECT TO authenticated USING (user_id = auth.uid());

-- 5. Atomic wallet operations (service role only) ---------------------------------

-- Adds/subtracts balance and writes a ledger row. Fails if the result would be negative.
CREATE OR REPLACE FUNCTION public.wallet_apply(
  p_user UUID, p_delta INTEGER, p_kind TEXT, p_description TEXT, p_actor TEXT DEFAULT 'system'
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_balance INTEGER;
BEGIN
  SELECT balance_cents INTO v_balance FROM public.profiles WHERE id = p_user FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'USER_NOT_FOUND'); END IF;
  IF v_balance + p_delta < 0 THEN
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'INSUFFICIENT_BALANCE', 'balance_cents', v_balance);
  END IF;
  UPDATE public.profiles SET balance_cents = v_balance + p_delta, updated_at = timezone('utc', now()) WHERE id = p_user;
  INSERT INTO public.wallet_ledger (user_id, delta_cents, balance_after_cents, kind, description, actor)
  VALUES (p_user, p_delta, v_balance + p_delta, p_kind, p_description, p_actor);
  RETURN jsonb_build_object('ok', TRUE, 'balance_cents', v_balance + p_delta);
END; $$;

-- Charges one usage event: chat (free message, else needs balance > 0, no charge),
-- image (free image, else p_cost), video (always p_cost).
CREATE OR REPLACE FUNCTION public.consume_usage(p_user UUID, p_kind TEXT, p_cost INTEGER DEFAULT 0)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE p RECORD;
BEGIN
  SELECT * INTO p FROM public.profiles WHERE id = p_user FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'USER_NOT_FOUND'); END IF;
  IF p.is_banned THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'BANNED'); END IF;

  IF p_kind = 'chat' THEN
    IF p.free_messages_remaining > 0 THEN
      UPDATE public.profiles SET free_messages_remaining = free_messages_remaining - 1, messages_used = messages_used + 1,
        last_seen_at = timezone('utc', now()) WHERE id = p_user;
      RETURN jsonb_build_object('ok', TRUE, 'charged_cents', 0, 'used_free', TRUE);
    ELSIF p.balance_cents > 0 THEN
      UPDATE public.profiles SET messages_used = messages_used + 1, last_seen_at = timezone('utc', now()) WHERE id = p_user;
      RETURN jsonb_build_object('ok', TRUE, 'charged_cents', 0, 'used_free', FALSE);
    END IF;
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'NO_ALLOWANCE');
  END IF;

  IF p_kind = 'image' AND p.free_images_remaining > 0 THEN
    UPDATE public.profiles SET free_images_remaining = free_images_remaining - 1, images_generated = images_generated + 1,
      last_seen_at = timezone('utc', now()) WHERE id = p_user;
    RETURN jsonb_build_object('ok', TRUE, 'charged_cents', 0, 'used_free', TRUE);
  END IF;

  IF p.balance_cents < p_cost THEN
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'INSUFFICIENT_BALANCE', 'balance_cents', p.balance_cents);
  END IF;
  UPDATE public.profiles SET
    balance_cents = balance_cents - p_cost,
    images_generated = images_generated + CASE WHEN p_kind = 'image' THEN 1 ELSE 0 END,
    videos_generated = videos_generated + CASE WHEN p_kind = 'video' THEN 1 ELSE 0 END,
    last_seen_at = timezone('utc', now()),
    updated_at = timezone('utc', now())
  WHERE id = p_user;
  INSERT INTO public.wallet_ledger (user_id, delta_cents, balance_after_cents, kind, description)
  VALUES (p_user, -p_cost, p.balance_cents - p_cost, p_kind, p_kind || ' generation');
  RETURN jsonb_build_object('ok', TRUE, 'charged_cents', p_cost, 'used_free', FALSE);
END; $$;

-- Approves or rejects a pending top-up exactly once (credits the wallet on approval).
CREATE OR REPLACE FUNCTION public.review_topup(p_id UUID, p_approve BOOLEAN, p_note TEXT, p_actor TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE t RECORD; v JSONB;
BEGIN
  SELECT * INTO t FROM public.topup_requests WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'NOT_FOUND'); END IF;
  IF t.status <> 'pending' THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'ALREADY_REVIEWED', 'status', t.status); END IF;
  UPDATE public.topup_requests
    SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
        admin_note = p_note, reviewed_by = p_actor, reviewed_at = timezone('utc', now())
    WHERE id = p_id;
  IF p_approve THEN
    v := public.wallet_apply(t.user_id, t.amount_cents, 'topup',
      'Top-up via ' || COALESCE(t.payment_method_name, 'manual') || COALESCE(' · ref ' || t.reference_code, ''), p_actor);
    RETURN jsonb_build_object('ok', TRUE, 'status', 'approved', 'balance_cents', v->'balance_cents');
  END IF;
  RETURN jsonb_build_object('ok', TRUE, 'status', 'rejected');
END; $$;

REVOKE EXECUTE ON FUNCTION public.wallet_apply(UUID, INTEGER, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.consume_usage(UUID, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.review_topup(UUID, BOOLEAN, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wallet_apply(UUID, INTEGER, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.consume_usage(UUID, TEXT, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.review_topup(UUID, BOOLEAN, TEXT, TEXT) TO service_role;

-- 6. Chat model configuration (API Integrations → Chat)
INSERT INTO public.app_config (key, value, is_public, description)
VALUES ('chat_config', '{"mode":"free_rotation","model":null,"fallbacks":[]}'::jsonb, FALSE, 'Chat model routing (free rotation or pinned model)')
ON CONFLICT (key) DO NOTHING;
