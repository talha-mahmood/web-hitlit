-- ============================================================================
-- 2-hour completion buffer for games/tournaments still being scored.
--
-- A game or tournament is marked COMPLETED when EITHER:
--   1. all of its matches have been scored (unchanged — trigger + cron), OR
--   2. its end time has passed — BUT if scoring has started on any match and
--      not every match is scored yet, it waits 2 more hours after the end
--      time before being marked COMPLETED.
--
-- "Scoring started" = any match has a scorecard linked, a manual score, or
-- is COMPLETED against a real opponent (a bye doesn't count).
--
-- Run AFTER 20261207_complete_game_when_all_matches_scored.sql (it defines
-- complete_games() and game_all_matches_scored()). Safe to re-run.
-- ============================================================================

create or replace function public.game_scoring_started(p_game_id uuid)
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select exists (
    select 1 from public.tournament_matches m
    where m.game_id = p_game_id
      and (
        m.cricket_match_id is not null
        or m.padel_match_id is not null
        or m.tennis_match_id is not null
        or m.badminton_match_id is not null
        or m.pickleball_match_id is not null
        or m.table_tennis_match_id is not null
        or m.football_match_id is not null
        or m.manual_score is not null
        or (m.status = 'COMPLETED' and m.team_b_id is not null)
      )
  );
$function$;

revoke all on function public.game_scoring_started(uuid) from public, anon;
grant execute on function public.game_scoring_started(uuid) to authenticated;

create or replace function public.expire_past_games()
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_expiring_ids uuid[];
begin
  with ends as (
    select g.id,
      greatest(
        (coalesce(g.end_date, g.game_date) + g.end_time) at time zone 'Asia/Karachi',
        coalesce(
          (select max(b.end_time) from public.bookings b where b.game_id = g.id and b.status <> 'CANCELLED'),
          (coalesce(g.end_date, g.game_date) + g.end_time) at time zone 'Asia/Karachi'
        )
      ) as ends_at
    from public.games g
    where g.deleted_at is null
      and g.status in ('OPEN', 'FULL', 'ONGOING')
  )
  select array_agg(e.id) into v_expiring_ids
  from ends e
  where public.game_all_matches_scored(e.id)
     or (
       e.ends_at < now()
       and (
         not public.game_scoring_started(e.id)
         or e.ends_at + interval '2 hours' < now()
       )
     );

  if v_expiring_ids is not null then
    perform public.complete_games(v_expiring_ids);
  end if;
end;
$function$;

select public.expire_past_games();
