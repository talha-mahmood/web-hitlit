-- ============================================================================
-- Force / suggest app updates.
--
-- One row per platform. When the app opens (and each time it comes back to
-- the foreground) it reads its row and compares it with its own version
-- (app.json "version", e.g. 1.2.4 — the version shown in the Play Store /
-- App Store, NOT the build number):
--
--   * installed version  < min_version     → full-screen "Update required"
--                                             screen; the app can't be used
--                                             until it's updated.
--   * installed version  < latest_version  → a dismissible "Update available"
--                                             popup (shown once per version).
--
-- To force everyone onto a release once it's live in the store:
--   update public.app_versions set min_version = '1.2.4' where platform = 'android';
--   update public.app_versions set min_version = '1.2.4' where platform = 'ios';
-- To only suggest it:
--   update public.app_versions set latest_version = '1.2.4' where platform = 'android';
--
-- Only takes effect for users on a version that includes this check (the
-- first build after this change onwards). Starts at 0.0.0 = nobody forced.
-- Safe to re-run.
-- ============================================================================

create table if not exists public.app_versions (
  platform text primary key check (platform in ('android', 'ios')),
  min_version text not null default '0.0.0' check (min_version ~ '^\d+(\.\d+){0,2}$'),
  latest_version text check (latest_version is null or latest_version ~ '^\d+(\.\d+){0,2}$'),
  -- Optional text under the title (blank = the app's default wording).
  message text check (message is null or char_length(message) <= 200),
  -- Optional store link override (blank = the app's built-in store link).
  store_url text,
  updated_at timestamptz not null default now()
);

alter table public.app_versions enable row level security;

-- Read by everyone (also before signing in). Only changed from the
-- dashboard / SQL editor — no write policy for app users.
drop policy if exists app_versions_select_all on public.app_versions;
create policy app_versions_select_all on public.app_versions
  for select to anon, authenticated using (true);

insert into public.app_versions (platform, min_version)
values ('android', '0.0.0'), ('ios', '0.0.0')
on conflict (platform) do nothing;

notify pgrst, 'reload schema';
