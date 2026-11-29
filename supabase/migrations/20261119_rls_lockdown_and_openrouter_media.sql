-- ============================================================================
-- LATSHIN AI — RLS LOCKDOWN + OPENROUTER MEDIA CONFIG
-- Run this in the Supabase SQL editor (Dashboard → SQL → New query).
--
-- WHY: every table was readable/writable through the public anon key because
-- Row Level Security was never enabled. That exposed the OpenRouter keys in
-- `api_keys`. After this migration only the service-role key (used by the
-- Vercel Functions in web-admin/api) can read secrets.
-- ============================================================================

-- 1. Enable RLS on every table in the public schema (no policy = no anon access)
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

-- 2. Safe, read-only public policies (non-secret data the app may read directly)
DROP POLICY IF EXISTS "public read feature flags" ON public.feature_flags;
CREATE POLICY "public read feature flags" ON public.feature_flags
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public read public config" ON public.app_config;
CREATE POLICY "public read public config" ON public.app_config
  FOR SELECT TO anon, authenticated USING (is_public = true);

DROP POLICY IF EXISTS "public read enabled models" ON public.models;
CREATE POLICY "public read enabled models" ON public.models
  FOR SELECT TO anon, authenticated USING (is_enabled = true);

DROP POLICY IF EXISTS "public read active tiers" ON public.subscription_tiers;
CREATE POLICY "public read active tiers" ON public.subscription_tiers
  FOR SELECT TO anon, authenticated USING (is_active = true);

-- api_keys, api_key_events, admin_users, audit_logs, users, payments, etc.
-- intentionally get NO policies: service-role only.

-- 3. Remove duplicate OpenRouter keys (keep the oldest row per key) and prevent new ones
DELETE FROM public.api_keys a
USING public.api_keys b
WHERE a.provider = b.provider
  AND a.encrypted_key = b.encrypted_key
  AND a.created_at > b.created_at;

CREATE UNIQUE INDEX IF NOT EXISTS uq_api_keys_provider_key
  ON public.api_keys (provider, encrypted_key);

-- 4. Higgsfield is retired: all media now goes through OpenRouter
UPDATE public.providers SET name = 'OpenRouter', is_active = TRUE WHERE id = 'openrouter';
UPDATE public.providers SET is_active = FALSE WHERE id = 'higgsfield';
DELETE FROM public.app_config WHERE key = 'higgsfield_api_credentials';

UPDATE public.feature_flags SET description = 'Enables AI image generation in the mobile client (OpenRouter Images API)'
  WHERE key = 'image_generation_enabled';
UPDATE public.feature_flags SET description = 'Enables AI video reels generation in the mobile client (OpenRouter Videos API)'
  WHERE key = 'video_reels_enabled';

-- 5. Editable OpenRouter media model choices (Web Admin → Media APIs)
INSERT INTO public.app_config (key, value, is_public, description)
VALUES (
  'media_models',
  '{"image_model":"x-ai/grok-imagine-image-2.0","video_model":"alibaba/wan-3.0","avatar_model":"heygen/heygen-avatar-6"}'::jsonb,
  TRUE,
  'OpenRouter models used for image / video generation'
)
ON CONFLICT (key) DO NOTHING;

-- 6. Public bucket for generated images/videos (written only by the service role)
INSERT INTO storage.buckets (id, name, public)
VALUES ('generated-media', 'generated-media', TRUE)
ON CONFLICT (id) DO NOTHING;
