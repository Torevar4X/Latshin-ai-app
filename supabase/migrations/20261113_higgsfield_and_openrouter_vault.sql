-- ============================================================================
-- LATSHIN AI — HIGGSFIELD, OPENROUTER VAULT & FEATURE FLAGS SEED MIGRATION
-- ============================================================================

-- Ensure core AI & Media providers exist for api_keys foreign key integrity
INSERT INTO public.providers (id, name, is_active)
VALUES
  ('openrouter', 'OpenRouter Chat AI', TRUE),
  ('higgsfield', 'Higgsfield Media AI', TRUE)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  is_active = TRUE;

-- Ensure phase feature flags exist (Images & Reels start disabled until Higgsfield key is configured)
INSERT INTO public.feature_flags (key, is_enabled, description, updated_at)
VALUES
  ('image_generation_enabled', FALSE, 'Enables AI image generation module in mobile client (Grok Imagine 2.0 via Higgsfield)', timezone('utc', now())),
  ('video_reels_enabled', FALSE, 'Enables AI video reels generation in mobile client (Higgsfield LTX-2.5, Kling 2.6, Grok 1.5, Supercomputer)', timezone('utc', now())),
  ('maintenance_mode', FALSE, 'Temporarily disables conversational chat requests for maintenance', timezone('utc', now()))
ON CONFLICT (key) DO NOTHING;

-- Ensure private server-only app_config slots exist
INSERT INTO public.app_config (key, value, is_public, description, updated_at)
VALUES
  ('higgsfield_api_credentials', '{"configured": false}'::jsonb, FALSE, 'Server-side Higgsfield API credentials (key_id:key_secret)', timezone('utc', now())),
  ('min_app_version', '"1.0.0"'::jsonb, TRUE, 'Minimum supported Android client version', timezone('utc', now()))
ON CONFLICT (key) DO NOTHING;
