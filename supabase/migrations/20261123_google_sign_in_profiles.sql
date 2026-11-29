-- ============================================================================
-- LATSHIN AI — GOOGLE SIGN-IN → SUBSCRIBERS
-- Run in Supabase → SQL Editor → New query → Run (after 20261120_accounts_wallet_topups.sql).
--
-- Every new auth user (email/password OR Google) gets a profile row, so they appear in
-- Web Admin → Subscribers with their email, real name and how they signed up.
-- Admins can still set a temporary password for Google users (Subscribers → Set temporary
-- password); the user can then also sign in with email + password.
-- ============================================================================

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS auth_provider TEXT NOT NULL DEFAULT 'email';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS google_avatar_url TEXT;

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name, auth_provider, google_avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NULLIF(trim(NEW.raw_user_meta_data->>'display_name'), ''),
      NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),   -- Google
      NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''),        -- Google
      split_part(NEW.email, '@', 1)
    ),
    COALESCE(NULLIF(NEW.raw_app_meta_data->>'provider', ''), 'email'),
    NULLIF(NEW.raw_user_meta_data->>'avatar_url', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_on_auth_user_created ON auth.users;
CREATE TRIGGER trg_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- An existing email account that later links Google keeps its row; record that Google is linked
-- and fill in a real name if we only had the email prefix.
CREATE OR REPLACE FUNCTION public.handle_auth_user_updated()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_providers JSONB := COALESCE(NEW.raw_app_meta_data->'providers', '[]'::jsonb);
BEGIN
  UPDATE public.profiles p SET
    email = COALESCE(NEW.email, p.email),
    auth_provider = CASE
      WHEN v_providers ? 'google' AND v_providers ? 'email' THEN 'email+google'
      WHEN v_providers ? 'google' THEN 'google'
      ELSE p.auth_provider END,
    display_name = CASE
      WHEN p.display_name IS NULL OR p.display_name = split_part(COALESCE(p.email, ''), '@', 1)
        THEN COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''), p.display_name)
      ELSE p.display_name END,
    google_avatar_url = COALESCE(NULLIF(NEW.raw_user_meta_data->>'avatar_url', ''), p.google_avatar_url)
  WHERE p.id = NEW.id;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS trg_on_auth_user_updated ON auth.users;
CREATE TRIGGER trg_on_auth_user_updated
  AFTER UPDATE OF raw_app_meta_data, raw_user_meta_data, email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_auth_user_updated();

-- Backfill: make sure every existing auth user has a profile, and tag Google users.
INSERT INTO public.profiles (id, email, display_name, auth_provider)
SELECT u.id, u.email,
       COALESCE(NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''), NULLIF(trim(u.raw_user_meta_data->>'name'), ''), split_part(u.email, '@', 1)),
       COALESCE(NULLIF(u.raw_app_meta_data->>'provider', ''), 'email')
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

UPDATE public.profiles p SET
  auth_provider = CASE
    WHEN COALESCE(u.raw_app_meta_data->'providers', '[]'::jsonb) ? 'google'
     AND COALESCE(u.raw_app_meta_data->'providers', '[]'::jsonb) ? 'email' THEN 'email+google'
    WHEN COALESCE(u.raw_app_meta_data->'providers', '[]'::jsonb) ? 'google' THEN 'google'
    ELSE p.auth_provider END,
  google_avatar_url = COALESCE(NULLIF(u.raw_user_meta_data->>'avatar_url', ''), p.google_avatar_url)
FROM auth.users u
WHERE u.id = p.id;
