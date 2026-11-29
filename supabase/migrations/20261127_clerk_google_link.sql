-- ============================================================================
-- LATSHIN AI — CLERK-BROKERED GOOGLE SIGN-IN
-- Run in Supabase → SQL Editor → New query → Run.
--
-- Google sign-in is now brokered by Clerk (see public-site/auth/clerk-*.html +
-- web-admin/api/clerk-exchange.ts). The resulting account is still a completely normal
-- Supabase Auth user — Clerk never touches the wallet, profile, or password. This column
-- just links the two ids so support/debugging can trace a profile back to its Clerk user.
-- ============================================================================

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS clerk_user_id TEXT UNIQUE;
CREATE INDEX IF NOT EXISTS idx_profiles_clerk_user_id ON public.profiles(clerk_user_id) WHERE clerk_user_id IS NOT NULL;
