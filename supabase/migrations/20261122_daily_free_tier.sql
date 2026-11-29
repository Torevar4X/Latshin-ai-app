-- ============================================================================
-- LATSHIN AI — FREE TIER RESETS EVERY 24 HOURS
-- Run in Supabase → SQL Editor → New query → Run (after 20261120_accounts_wallet_topups.sql).
--
-- Each profile gets a rolling 24-hour window. When a window has passed, the free allowance
-- is topped back up to 30 messages + 3 images (an admin-granted higher allowance is kept).
-- The refresh happens lazily: on every usage charge and whenever the app loads /api/me.
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS free_reset_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now());

-- Tops the free allowance back up when the 24-hour window has passed. Returns the next reset time.
CREATE OR REPLACE FUNCTION public.refresh_free_allowance(p_user UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_reset TIMESTAMPTZ; v_now TIMESTAMPTZ := timezone('utc', now());
BEGIN
  UPDATE public.profiles
    SET free_messages_remaining = GREATEST(free_messages_remaining, 30),
        free_images_remaining = GREATEST(free_images_remaining, 3),
        -- jump straight to the current window so a user who was away for days isn't "owed" resets
        free_reset_at = free_reset_at + floor(extract(epoch FROM (v_now - free_reset_at)) / 86400) * interval '24 hours',
        updated_at = v_now
    WHERE id = p_user AND free_reset_at <= v_now - interval '24 hours'
    RETURNING free_reset_at INTO v_reset;
  IF v_reset IS NULL THEN
    SELECT free_reset_at INTO v_reset FROM public.profiles WHERE id = p_user;
  END IF;
  IF v_reset IS NULL THEN RETURN jsonb_build_object('ok', FALSE, 'reason', 'USER_NOT_FOUND'); END IF;
  RETURN jsonb_build_object('ok', TRUE, 'next_reset_at', v_reset + interval '24 hours');
END; $$;

-- consume_usage: same as before, but refreshes the daily allowance first.
CREATE OR REPLACE FUNCTION public.consume_usage(p_user UUID, p_kind TEXT, p_cost INTEGER DEFAULT 0)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE p RECORD;
BEGIN
  PERFORM public.refresh_free_allowance(p_user);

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
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'NO_ALLOWANCE', 'next_reset_at', p.free_reset_at + interval '24 hours');
  END IF;

  IF p_kind = 'image' AND p.free_images_remaining > 0 THEN
    UPDATE public.profiles SET free_images_remaining = free_images_remaining - 1, images_generated = images_generated + 1,
      last_seen_at = timezone('utc', now()) WHERE id = p_user;
    RETURN jsonb_build_object('ok', TRUE, 'charged_cents', 0, 'used_free', TRUE);
  END IF;

  IF p.balance_cents < p_cost THEN
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'INSUFFICIENT_BALANCE', 'balance_cents', p.balance_cents,
      'next_reset_at', p.free_reset_at + interval '24 hours');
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

REVOKE EXECUTE ON FUNCTION public.refresh_free_allowance(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_free_allowance(UUID) TO service_role;
REVOKE EXECUTE ON FUNCTION public.consume_usage(UUID, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_usage(UUID, TEXT, INTEGER) TO service_role;
