-- ============================================================================
-- LATSHIN AI — MODEL PRICING, OFFERS & AUTO-FOLLOW OPENROUTER PRICES
-- Run in Supabase → SQL Editor → New query → Run.
--
-- * model_pricing        the image / video / avatar models users can pick in the app,
--                        with the app price, an optional offer, and auto-follow settings
-- * model_price_events   history of every price change (manual, automatic, or held for review)
-- Seeds the three models the app already uses at today's prices ($0.05/image, $0.07/second).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.model_pricing (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id TEXT NOT NULL UNIQUE,                       -- OpenRouter model id
  kind TEXT NOT NULL CHECK (kind IN ('image', 'video', 'avatar')),
  name TEXT NOT NULL,
  name_ar TEXT,
  description_en TEXT,
  description_ar TEXT,
  -- App price in USD cents: per image (image) or per second (video / avatar). Fractions allowed.
  price_cents NUMERIC(10, 3) NOT NULL CHECK (price_cents >= 0 AND price_cents <= 100000),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,               -- shown in the app's model picker
  is_default BOOLEAN NOT NULL DEFAULT FALSE,           -- pre-selected model for its kind
  sort_order INTEGER NOT NULL DEFAULT 0,
  -- Offer
  offer_percent INTEGER NOT NULL DEFAULT 0 CHECK (offer_percent >= 0 AND offer_percent <= 90),
  offer_label_en TEXT,
  offer_label_ar TEXT,
  offer_ends_at TIMESTAMPTZ,
  -- Auto-follow the OpenRouter price
  auto_follow BOOLEAN NOT NULL DEFAULT FALSE,
  provider_sku TEXT,                                   -- e.g. 'image', 'image_output', 'duration_seconds_1080p'
  provider_price NUMERIC(18, 10),                      -- OpenRouter price for that SKU when the app price was last set
  provider_checked_at TIMESTAMPTZ,
  provider_status TEXT,                                -- 'ok' | 'not_found' | 'held' | 'error'
  last_change_pct NUMERIC(8, 2),
  last_change_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX IF NOT EXISTS idx_model_pricing_kind ON public.model_pricing(kind, sort_order);
-- At most one default per kind
CREATE UNIQUE INDEX IF NOT EXISTS uq_model_pricing_default ON public.model_pricing(kind) WHERE is_default;

CREATE TABLE IF NOT EXISTS public.model_price_events (
  id BIGSERIAL PRIMARY KEY,
  model_id TEXT NOT NULL,
  old_price_cents NUMERIC(10, 3),
  new_price_cents NUMERIC(10, 3),
  provider_old NUMERIC(18, 10),
  provider_new NUMERIC(18, 10),
  change_pct NUMERIC(8, 2),
  reason TEXT NOT NULL CHECK (reason IN ('manual', 'auto', 'held', 'accepted')),
  actor TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);
CREATE INDEX IF NOT EXISTS idx_model_price_events_model ON public.model_price_events(model_id, created_at DESC);

ALTER TABLE public.model_pricing ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.model_price_events ENABLE ROW LEVEL SECURITY;

-- Seed today's models + prices (skipped if they already exist)
INSERT INTO public.model_pricing (model_id, kind, name, name_ar, description_en, description_ar, price_cents, is_default, sort_order)
VALUES
  ('x-ai/grok-imagine-image-2.0', 'image', 'Grok Imagine 2.0', 'Grok Imagine 2.0',
   'High-quality images and edits from a reference photo', 'صور عالية الجودة وتعديل صورة مرجعية', 5, TRUE, 0),
  ('alibaba/wan-3.0', 'video', 'Wan 3.0', 'Wan 3.0',
   'Text-to-video & image-to-video with audio', 'فيديو من النص أو الصورة مع صوت مدمج', 7, TRUE, 0),
  ('heygen/heygen-avatar-6', 'avatar', 'Avatar', 'أفاتار',
   'Photo + audio lip-sync animation', 'مزامنة الشفاه للشخصية (صورة + ملف صوتي)', 7, TRUE, 0)
ON CONFLICT (model_id) DO NOTHING;
