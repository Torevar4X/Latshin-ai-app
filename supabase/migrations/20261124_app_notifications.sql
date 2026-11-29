-- ============================================================================
-- LATSHIN AI — IN-APP NOTIFICATIONS (published from Web Admin → Notifications)
-- Run in Supabase → SQL Editor → New query → Run.
--
-- * app_notifications       one row per broadcast (bilingual, typed, targeted, schedulable)
-- * app_notification_reads  which user has read / dismissed which notification
-- All access goes through the API with the service role.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.app_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL DEFAULT 'announcement'
    CHECK (kind IN ('update', 'announcement', 'offer', 'maintenance', 'feature', 'general')),
  title_ar TEXT NOT NULL,
  title_en TEXT NOT NULL,
  body_ar TEXT NOT NULL DEFAULT '',
  body_en TEXT NOT NULL DEFAULT '',
  cta_label_ar TEXT,
  cta_label_en TEXT,
  cta_url TEXT,
  image_url TEXT,
  -- 'important' also opens as a pop-up the next time the user opens the app
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'important')),
  audience TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'with_balance', 'no_balance', 'new_users')),
  platform TEXT NOT NULL DEFAULT 'all' CHECK (platform IN ('all', 'android', 'web')),
  -- App updates: only shown to Android builds with versionCode below this number
  below_build INTEGER,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,   -- template details (version, changes, promo code, window…)
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  publish_at TIMESTAMPTZ,                     -- NULL = immediately when published; future = scheduled
  expires_at TIMESTAMPTZ,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX IF NOT EXISTS idx_app_notifications_live ON public.app_notifications(status, publish_at DESC);

CREATE TABLE IF NOT EXISTS public.app_notification_reads (
  notification_id UUID NOT NULL REFERENCES public.app_notifications(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (notification_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_app_notification_reads_user ON public.app_notification_reads(user_id);

ALTER TABLE public.app_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_notification_reads ENABLE ROW LEVEL SECURITY;

-- Read counts per notification (for the admin list)
CREATE OR REPLACE VIEW public.app_notification_stats
WITH (security_invoker = true) AS
  SELECT notification_id, count(*)::INTEGER AS reads
  FROM public.app_notification_reads
  GROUP BY notification_id;
REVOKE ALL ON public.app_notification_stats FROM anon, authenticated;
