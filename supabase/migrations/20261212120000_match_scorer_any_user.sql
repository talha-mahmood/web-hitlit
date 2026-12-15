-- Any app user can be made a match's scorer (Select Scorer's search), and
-- once someone is, only they score it.
--
-- Safe to run more than once: everything is CREATE OR REPLACE / DROP ... IF
-- EXISTS first. The notification trigger, is_assigned_cricket_scorer and the
-- three *_assigned_scorer policies are already live from an earlier run of
-- this same SQL — they're repeated here so the repo matches the database.
-- New in this file: games_select_assigned_scorer.

-- 1. Notify the user the host just made the scorer of a match.
create or replace function public.notify_match_scorer_assigned()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_title text;
  v_is_tournament boolean;
  v_team_a text;
  v_team_b text;
begin
  if new.scorer_user_id is null then return new; end if;
  if tg_op = 'UPDATE' and old.scorer_user_id is not distinct from new.scorer_user_id then return new; end if;

  select g.game_type = 'TOURNAMENT', nullif(trim(g.title), '')
    into v_is_tournament, v_title
    from public.games g where g.id = new.game_id;
  v_is_tournament := coalesce(v_is_tournament, false);

  select name into v_team_a from public.tournament_teams where id = new.team_a_id;
  select name into v_team_b from public.tournament_teams where id = new.team_b_id;

  -- create_notification skips the host assigning themselves.
  perform public.create_notification(
    new.scorer_user_id,
    'You are the scorer',
    'You have been made the scorer of '
      || coalesce(v_team_a, 'Team A') || ' vs ' || coalesce(v_team_b, 'Team B')
      || case when v_title is not null then ' in ' || v_title else '' end
      || '. Open the match and tap "Score this Match" to start scoring.',
    'scorer_assigned',
    jsonb_build_object(
      'eventCategory', 'scorer_assigned',
      'gameId', new.game_id,
      'tournamentMatchId', new.id,
      'isTournament', v_is_tournament
    )
  );
  return new;
end;
$function$;

drop trigger if exists trg_notify_match_scorer_assigned on public.tournament_matches;
create trigger trg_notify_match_scorer_assigned
  after insert or update of scorer_user_id on public.tournament_matches
  for each row execute function public.notify_match_scorer_assigned();

-- 2. The assigned scorer can write the match's scorecard even when someone
--    else (e.g. the host) created it.
create or replace function public.is_assigned_cricket_scorer(p_cricket_match_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1 from public.tournament_matches tm
     where tm.cricket_match_id = p_cricket_match_id
       and tm.scorer_user_id = auth.uid()
  );
$function$;

drop policy if exists cricket_matches_assigned_scorer on public.cricket_matches;
create policy cricket_matches_assigned_scorer on public.cricket_matches
  for update
  using (public.is_assigned_cricket_scorer(id))
  with check (public.is_assigned_cricket_scorer(id));

drop policy if exists cricket_innings_assigned_scorer on public.cricket_innings;
create policy cricket_innings_assigned_scorer on public.cricket_innings
  for all
  using (public.is_assigned_cricket_scorer(match_id))
  with check (public.is_assigned_cricket_scorer(match_id));

drop policy if exists cricket_balls_assigned_scorer on public.cricket_balls;
create policy cricket_balls_assigned_scorer on public.cricket_balls
  for all
  using (exists (
    select 1 from public.cricket_innings i
     where i.id = cricket_balls.innings_id and public.is_assigned_cricket_scorer(i.match_id)
  ))
  with check (exists (
    select 1 from public.cricket_innings i
     where i.id = cricket_balls.innings_id and public.is_assigned_cricket_scorer(i.match_id)
  ));

-- 3. A scorer picked from outside a private / squad-only game can still open
--    that game's page to reach "Score this Match". Checked through a
--    SECURITY DEFINER function (no RLS inside it): tournament_matches' own
--    host policy reads games, so a plain subquery here would recurse.
create or replace function public.is_scorer_in_game(p_game_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (
    select 1 from public.tournament_matches tm
     where tm.game_id = p_game_id
       and tm.scorer_user_id = auth.uid()
  );
$function$;

drop policy if exists games_select_assigned_scorer on public.games;
create policy games_select_assigned_scorer on public.games
  for select
  using (public.is_scorer_in_game(id));
