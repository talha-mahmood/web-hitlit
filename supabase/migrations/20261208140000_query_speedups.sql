-- ============================================================================
-- Query speed-ups (no behaviour change).
--
-- 1. Row-level security policies call auth.uid() / is_superadmin() once PER
--    ROW. Wrapping them as (select auth.uid()) makes Postgres work them out
--    once per query instead — Supabase's own recommended fix (performance
--    advisor "auth_rls_initplan"). Every policy keeps exactly the same rule;
--    only how it's evaluated changes. Done automatically for every policy in
--    the public schema that still has the per-row form.
--
-- 2. Indexes on the foreign keys the app's lists, details pages and chats
--    join on (performance advisor "unindexed_foreign_keys").
--
-- Safe to re-run.
-- ============================================================================

-- ── 1. auth.uid() / is_superadmin() evaluated once per query ───────────────
do $$
declare
  r record;
  v_qual text;
  v_check text;
  v_sql text;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
  loop
    v_qual := r.qual;
    v_check := r.with_check;

    if v_qual is not null then
      v_qual := replace(replace(v_qual, '( SELECT auth.uid() AS uid)', '__UID__'), '( SELECT is_superadmin() AS is_superadmin)', '__SA__');
      v_qual := regexp_replace(v_qual, 'auth\.uid\(\)', '(select auth.uid())', 'g');
      v_qual := regexp_replace(v_qual, '(?<![a-z_.])is_superadmin\(\)', '(select is_superadmin())', 'g');
      v_qual := replace(replace(v_qual, '__UID__', '( SELECT auth.uid() AS uid)'), '__SA__', '( SELECT is_superadmin() AS is_superadmin)');
    end if;
    if v_check is not null then
      v_check := replace(replace(v_check, '( SELECT auth.uid() AS uid)', '__UID__'), '( SELECT is_superadmin() AS is_superadmin)', '__SA__');
      v_check := regexp_replace(v_check, 'auth\.uid\(\)', '(select auth.uid())', 'g');
      v_check := regexp_replace(v_check, '(?<![a-z_.])is_superadmin\(\)', '(select is_superadmin())', 'g');
      v_check := replace(replace(v_check, '__UID__', '( SELECT auth.uid() AS uid)'), '__SA__', '( SELECT is_superadmin() AS is_superadmin)');
    end if;

    if v_qual is distinct from r.qual or v_check is distinct from r.with_check then
      v_sql := format('alter policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
      if v_qual is not null then
        v_sql := v_sql || ' using (' || v_qual || ')';
      end if;
      if v_check is not null then
        v_sql := v_sql || ' with check (' || v_check || ')';
      end if;
      execute v_sql;
    end if;
  end loop;
end $$;

-- ── 2. Foreign-key indexes on hot read paths ────────────────────────────────
-- Events
create index if not exists event_members_event_id_idx on public.event_members (event_id);
create index if not exists event_members_user_id_idx on public.event_members (user_id);
create index if not exists events_event_owner_id_idx on public.events (event_owner_id);
create index if not exists event_messages_event_id_idx on public.event_messages (event_id);
create index if not exists event_messages_sender_id_idx on public.event_messages (sender_id);
create index if not exists event_messages_parent_id_idx on public.event_messages (parent_id);
create index if not exists event_invites_invited_user_id_idx on public.event_invites (invited_user_id);
create index if not exists event_chat_reads_event_id_idx on public.event_chat_reads (event_id);

-- Games / tournaments
create index if not exists games_squad_id_idx on public.games (squad_id);
create index if not exists games_court_id_idx on public.games (court_id);
create index if not exists games_booking_id_idx on public.games (booking_id);
create index if not exists favorite_games_game_id_idx on public.favorite_games (game_id);
create index if not exists game_messages_sender_id_idx on public.game_messages (sender_id);
create index if not exists game_messages_parent_id_idx on public.game_messages (parent_id);
create index if not exists game_chat_reads_game_id_idx on public.game_chat_reads (game_id);
create index if not exists game_squad_invites_team_id_idx on public.game_squad_invites (team_id);
create index if not exists tournament_team_members_user_id_idx on public.tournament_team_members (user_id);
create index if not exists tournament_teams_filled_by_squad_id_idx on public.tournament_teams (filled_by_squad_id);
create index if not exists tournament_teams_pool_id_idx on public.tournament_teams (pool_id);
create index if not exists tournament_teams_captain_id_idx on public.tournament_teams (captain_id);
create index if not exists tournament_matches_team_a_id_idx on public.tournament_matches (team_a_id);
create index if not exists tournament_matches_team_b_id_idx on public.tournament_matches (team_b_id);
create index if not exists tournament_matches_winner_team_id_idx on public.tournament_matches (winner_team_id);
create index if not exists tournament_matches_pool_id_idx on public.tournament_matches (pool_id);
create index if not exists tournament_matches_scorer_user_id_idx on public.tournament_matches (scorer_user_id);
create index if not exists tournament_matches_cricket_match_id_idx on public.tournament_matches (cricket_match_id);
create index if not exists tournament_matches_football_match_id_idx on public.tournament_matches (football_match_id);
create index if not exists tournament_matches_padel_match_id_idx on public.tournament_matches (padel_match_id);
create index if not exists tournament_matches_tennis_match_id_idx on public.tournament_matches (tennis_match_id);
create index if not exists tournament_matches_badminton_match_id_idx on public.tournament_matches (badminton_match_id);
create index if not exists tournament_matches_pickleball_match_id_idx on public.tournament_matches (pickleball_match_id);
create index if not exists tournament_matches_table_tennis_match_id_idx on public.tournament_matches (table_tennis_match_id);

-- Teams / clubs / camps
create index if not exists squad_messages_sender_id_idx on public.squad_messages (sender_id);
create index if not exists squad_messages_parent_id_idx on public.squad_messages (parent_id);
create index if not exists squad_chat_reads_squad_id_idx on public.squad_chat_reads (squad_id);
create index if not exists squad_invites_invited_user_id_idx on public.squad_invites (invited_user_id);
create index if not exists team_messages_sender_id_idx on public.team_messages (sender_id);
create index if not exists team_messages_parent_id_idx on public.team_messages (parent_id);
create index if not exists team_chat_reads_team_id_idx on public.team_chat_reads (team_id);
create index if not exists team_fixtures_game_id_idx on public.team_fixtures (game_id);

-- Payments, venues, community
create index if not exists payment_receipts_user_id_idx on public.payment_receipts (user_id);
create index if not exists favorite_venues_venue_id_idx on public.favorite_venues (venue_id);
create index if not exists venue_reviews_booking_id_idx on public.venue_reviews (booking_id);
create index if not exists community_comments_user_id_idx on public.community_comments (user_id);
create index if not exists poll_votes_voter_id_idx on public.poll_votes (voter_id);
create index if not exists match_results_cricket_match_id_idx on public.match_results (cricket_match_id);
create index if not exists match_results_football_match_id_idx on public.match_results (football_match_id);

analyze;

notify pgrst, 'reload schema';
