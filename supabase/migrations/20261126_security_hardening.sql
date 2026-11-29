-- ============================================================================
-- LATSHIN AI — SECURITY HARDENING
-- Run in Supabase → SQL Editor → New query → Run.
--
-- 1. Atomic, idempotent video refund  → closes a double-refund race (free credit)
-- 2. admin_login_attempts table       → lets the API throttle admin-code brute force
-- ============================================================================

-- 1. One refund per job, even under concurrent status polls ---------------------
-- A failed video job credits the wallet once. The old code did SELECT-then-INSERT,
-- so two concurrent /api/video/status calls could both refund. This makes it atomic:
-- the profile row is locked and a unique index rejects a second refund for the same job.
CREATE UNIQUE INDEX IF NOT EXISTS uq_wallet_refund_once
  ON public.wallet_ledger (user_id, description)
  WHERE kind = 'refund';

CREATE OR REPLACE FUNCTION public.refund_once(p_user UUID, p_cents INTEGER, p_description TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_balance INTEGER;
BEGIN
  IF p_cents <= 0 THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'NOTHING_TO_REFUND'); END IF;
  SELECT balance_cents INTO v_balance FROM public.profiles WHERE id = p_user FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'USER_NOT_FOUND'); END IF;
  -- Unique index makes this the single source of truth; a replay hits the conflict and no-ops.
  BEGIN
    INSERT INTO public.wallet_ledger (user_id, delta_cents, balance_after_cents, kind, description, actor)
    VALUES (p_user, p_cents, v_balance + p_cents, 'refund', p_description, 'system');
  EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', TRUE, 'already_refunded', TRUE);
  END;
  UPDATE public.profiles SET balance_cents = balance_cents + p_cents, updated_at = timezone('utc', now()) WHERE id = p_user;
  RETURN jsonb_build_object('ok', TRUE, 'balance_cents', v_balance + p_cents);
END; $$;

REVOKE EXECUTE ON FUNCTION public.refund_once(UUID, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_once(UUID, INTEGER, TEXT) TO service_role;

-- 2. Admin login throttle ------------------------------------------------------
-- /api/admin/login records every attempt here and blocks an IP after too many
-- failures in a short window, so a short security code can't be brute-forced.
CREATE TABLE IF NOT EXISTS public.admin_login_attempts (
  id BIGSERIAL PRIMARY KEY,
  ip TEXT NOT NULL,
  success BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX IF NOT EXISTS idx_admin_login_attempts_ip ON public.admin_login_attempts(ip, created_at DESC);
ALTER TABLE public.admin_login_attempts ENABLE ROW LEVEL SECURITY;  -- service-role only, no policies
