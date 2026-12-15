-- ============================================================================
-- FORCE UPDATE TO 1.2.4 — Android + iPhone
--
-- Run this in the Supabase SQL Editor ONLY when version 1.2.4 is approved and
-- LIVE in BOTH the Google Play Store and the Apple App Store.
-- Running it earlier sends users to a store page that still has the old
-- version, and they'd be stuck on the "Update Required" screen.
--
-- After this, anyone opening the app on a version below 1.2.4 sees the
-- full-screen "Update Required" screen and can't use the app until they
-- update. (Only works for users who already have a version that includes
-- the update check — 1.2.4 onwards.)
--
-- Needs supabase/migrations/20261208150000_app_versions.sql to have been
-- run once before.
-- ============================================================================

update public.app_versions
   set min_version = '1.2.4',
       latest_version = '1.2.4',
       updated_at = now()
 where platform in ('android', 'ios');

-- Check the result: both rows should show 1.2.4.
select platform, min_version, latest_version, updated_at
  from public.app_versions
 order by platform;
