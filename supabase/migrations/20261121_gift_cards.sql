-- ============================================================================
-- LATSHIN AI — GIFT CARDS (prepaid balance codes)
-- Run in Supabase → SQL Editor → New query → Run (after 20261120_accounts_wallet_topups.sql).
--
-- * gift_cards           one row per single-use code (value in cents)
-- * gift_card_attempts   redemption attempts (brute-force throttle)
-- * redeem_gift_card()   atomic: lock card → mark redeemed → credit wallet
-- ============================================================================

-- 1. Allow 'gift_card' in the wallet ledger ------------------------------------------
ALTER TABLE public.wallet_ledger DROP CONSTRAINT IF EXISTS wallet_ledger_kind_check;
ALTER TABLE public.wallet_ledger ADD CONSTRAINT wallet_ledger_kind_check
  CHECK (kind IN ('topup', 'admin_adjustment', 'image', 'video', 'refund', 'promo', 'gift_card'));

-- 2. Gift cards ----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gift_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 100 AND amount_cents <= 100000),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled', 'redeemed')),
  batch_label TEXT,
  note TEXT,
  expires_at TIMESTAMPTZ,
  redeemed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  redeemed_at TIMESTAMPTZ,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX IF NOT EXISTS idx_gift_cards_status ON public.gift_cards(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gift_cards_batch ON public.gift_cards(batch_label);
CREATE INDEX IF NOT EXISTS idx_gift_cards_redeemed_by ON public.gift_cards(redeemed_by);

CREATE TABLE IF NOT EXISTS public.gift_card_attempts (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  success BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX IF NOT EXISTS idx_gift_card_attempts_user ON public.gift_card_attempts(user_id, created_at DESC);

-- Codes are secrets: no client access at all, everything goes through the API (service role).
ALTER TABLE public.gift_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gift_card_attempts ENABLE ROW LEVEL SECURITY;

-- 3. Atomic redemption ------------------------------------------------------------------
-- Returns { ok, amount_cents, balance_cents } or { ok:false, reason }.
-- reasons: TOO_MANY_ATTEMPTS, BANNED, USER_NOT_FOUND, NOT_FOUND, DISABLED, ALREADY_REDEEMED, EXPIRED
CREATE OR REPLACE FUNCTION public.redeem_gift_card(p_code TEXT, p_user UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE g RECORD; p RECORD; v JSONB; v_failures INTEGER;
BEGIN
  SELECT count(*) INTO v_failures FROM public.gift_card_attempts
    WHERE user_id = p_user AND success = FALSE AND created_at > timezone('utc', now()) - interval '1 hour';
  IF v_failures >= 10 THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'TOO_MANY_ATTEMPTS'); END IF;

  SELECT id, is_banned INTO p FROM public.profiles WHERE id = p_user;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'USER_NOT_FOUND'); END IF;
  IF p.is_banned THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'BANNED'); END IF;

  SELECT * INTO g FROM public.gift_cards WHERE code = upper(trim(p_code)) FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.gift_card_attempts (user_id, success) VALUES (p_user, FALSE);
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'NOT_FOUND');
  END IF;
  IF g.status = 'redeemed' THEN
    INSERT INTO public.gift_card_attempts (user_id, success) VALUES (p_user, FALSE);
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'ALREADY_REDEEMED');
  END IF;
  IF g.status = 'disabled' THEN
    INSERT INTO public.gift_card_attempts (user_id, success) VALUES (p_user, FALSE);
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'DISABLED');
  END IF;
  IF g.expires_at IS NOT NULL AND g.expires_at < timezone('utc', now()) THEN
    INSERT INTO public.gift_card_attempts (user_id, success) VALUES (p_user, FALSE);
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'EXPIRED');
  END IF;

  UPDATE public.gift_cards
    SET status = 'redeemed', redeemed_by = p_user, redeemed_at = timezone('utc', now()), updated_at = timezone('utc', now())
    WHERE id = g.id;
  v := public.wallet_apply(p_user, g.amount_cents, 'gift_card', 'Gift card ' || g.code, 'user');
  IF NOT COALESCE((v->>'ok')::BOOLEAN, FALSE) THEN
    RAISE EXCEPTION 'wallet_apply failed: %', v->>'reason'; -- rolls the card back to active
  END IF;
  INSERT INTO public.gift_card_attempts (user_id, success) VALUES (p_user, TRUE);
  RETURN jsonb_build_object('ok', TRUE, 'amount_cents', g.amount_cents, 'balance_cents', v->'balance_cents');
END; $$;

REVOKE EXECUTE ON FUNCTION public.redeem_gift_card(TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_gift_card(TEXT, UUID) TO service_role;
