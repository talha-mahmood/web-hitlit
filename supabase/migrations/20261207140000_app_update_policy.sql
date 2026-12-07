-- Backend-controlled app update policy (read by AppUpdatePrompt on every
-- app open). Per platform:
--   • min_supported_version — an install older than this gets a MANDATORY
--     update popup (the app can't be used until it's updated). Raise it in
--     this table when a release must be forced; leave it to make a release
--     optional.
--   • A store version newer than the install (but the install still at or
--     above the minimum) only gets an OPTIONAL "Update / Later" popup.
-- Nothing is forced until min_supported_version is raised here.
create table if not exists public.app_update_policy (
  platform text primary key check (platform in ('android', 'ios')),
  min_supported_version text not null default '0.0.0' check (min_supported_version ~ '^\d+(\.\d+){0,3}$'),
  release_notes text,
  updated_at timestamptz not null default now()
);

insert into public.app_update_policy (platform) values ('android'), ('ios')
on conflict (platform) do nothing;

alter table public.app_update_policy enable row level security;

-- Everyone (signed in or not — the check runs before login too) can read it.
drop policy if exists app_update_policy_read on public.app_update_policy;
create policy app_update_policy_read on public.app_update_policy
  for select using (true);

-- Only a superadmin can change it (or edit it in the Supabase dashboard).
drop policy if exists app_update_policy_write on public.app_update_policy;
create policy app_update_policy_write on public.app_update_policy
  for update using (public.is_superadmin()) with check (public.is_superadmin());

grant select on public.app_update_policy to anon, authenticated;
