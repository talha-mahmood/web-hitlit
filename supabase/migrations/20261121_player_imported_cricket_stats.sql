-- Career cricket stats imported by a superadmin from an Excel sheet (Super
-- Admin → Import Profile). One row per (player, cricket sub-sport): Hard
-- Ball or Tape Ball. Re-importing for the same pair replaces the row.
--
-- These numbers are merged ON TOP of the stats the app computes from real
-- scored matches, on the Player Profile / Player Overview / Statistics tabs
-- only. They never create match rows, so Matches/Tournaments/Insights/etc.
-- stay exactly as they are.
create table if not exists public.player_imported_cricket_stats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  sport_id uuid not null references public.sports(id) on delete cascade,
  -- { formats: { T10|T20|Club|ODI: { batting, bowling, fielding } }, profile: {...} }
  -- shape defined in src/lib/importedCricketStats.ts
  stats jsonb not null,
  source_file_name text,
  imported_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint player_imported_cricket_stats_user_sport_key unique (user_id, sport_id)
);

create index if not exists player_imported_cricket_stats_user_idx
  on public.player_imported_cricket_stats (user_id);

alter table public.player_imported_cricket_stats enable row level security;

-- Anyone signed in can view a player's profile stats (same as cricket_matches).
drop policy if exists player_imported_cricket_stats_select on public.player_imported_cricket_stats;
create policy player_imported_cricket_stats_select on public.player_imported_cricket_stats
  for select to authenticated using (true);

-- Only a superadmin can import / replace / remove.
drop policy if exists player_imported_cricket_stats_insert on public.player_imported_cricket_stats;
create policy player_imported_cricket_stats_insert on public.player_imported_cricket_stats
  for insert to authenticated with check (public.is_superadmin());

drop policy if exists player_imported_cricket_stats_update on public.player_imported_cricket_stats;
create policy player_imported_cricket_stats_update on public.player_imported_cricket_stats
  for update to authenticated using (public.is_superadmin()) with check (public.is_superadmin());

drop policy if exists player_imported_cricket_stats_delete on public.player_imported_cricket_stats;
create policy player_imported_cricket_stats_delete on public.player_imported_cricket_stats
  for delete to authenticated using (public.is_superadmin());

grant select, insert, update, delete on public.player_imported_cricket_stats to authenticated;
