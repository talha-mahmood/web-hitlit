-- A game or tournament is marked COMPLETED as soon as EITHER:
--   1. its end time has passed (already handled every 10 min by the
--      expire-past-games cron job), OR
--   2. all of its matches have been scored.
--
-- "All matches scored" means:
--   * Regular game: it has at least one match and every match is COMPLETED.
--   * Tournament: every match is COMPLETED AND the tournament has actually
--     reached its end, i.e. the latest round is a single (non-pool) match — the
--     final. A league's round-1 stage never counts (playoffs come after it),
--     and neither does a pool/group stage or any round with several matches
--     (the next round still has to be generated from its winners).
--
-- The check runs right away whenever a match changes (trigger) and again in
-- the 10-minute cron as a safety net.

-- Shared completion step (history rows + status) so the cron and the trigger
-- record exactly the same thing.
create or replace function public.complete_games(p_game_ids uuid[])
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_ids uuid[];
begin
  -- Only games still active, so nothing is recorded twice.
  select array_agg(g.id) into v_ids
  from public.games g
  where g.id = any(p_game_ids)
    and g.deleted_at is null
    and g.status in ('OPEN', 'FULL', 'ONGOING');
  if v_ids is null then return; end if;

  insert into public.game_history (user_id, game_id, sport_id, venue_id, title, game_date, start_time, end_time, role, game_type)
  select gp.user_id, g.id, g.sport_id, g.venue_id, g.title, g.game_date, g.start_time, g.end_time,
    case when gp.user_id = g.creator_id then 'creator' else 'player' end, g.game_type
  from public.game_players gp
  join public.games g on g.id = gp.game_id
  where g.id = any(v_ids) and gp.status = 'JOINED';

  insert into public.game_history (user_id, game_id, sport_id, venue_id, title, game_date, start_time, end_time, role, game_type)
  select ttm.user_id, g.id, g.sport_id, g.venue_id, g.title, g.game_date, g.start_time, g.end_time,
    case when ttm.user_id = g.creator_id then 'creator' else 'player' end, g.game_type
  from public.tournament_team_members ttm
  join public.tournament_teams tt on tt.id = ttm.team_id
  join public.games g on g.id = tt.game_id
  where g.id = any(v_ids) and tt.status = 'APPROVED' and ttm.status = 'JOINED' and ttm.user_id is not null;

  update public.games set status = 'COMPLETED' where id = any(v_ids);
end;
$function$;

revoke all on function public.complete_games(uuid[]) from public, anon, authenticated;

create or replace function public.game_all_matches_scored(p_game_id uuid)
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  with g as (
    select game_type, tournament_format from public.games where id = p_game_id
  ),
  m as (
    select round, pool_id, status from public.tournament_matches where game_id = p_game_id
  ),
  latest as (
    select max(round) as r from m
  )
  select
    exists (select 1 from m)
    and not exists (select 1 from m where status <> 'COMPLETED')
    and (
      (select game_type from g) is distinct from 'TOURNAMENT'
      or (
        not ((select tournament_format from g) = 'LEAGUE' and (select r from latest) = 1)
        and (select count(*) from m where m.round = (select r from latest) and m.pool_id is null) = 1
        and not exists (select 1 from m where m.round = (select r from latest) and m.pool_id is not null)
      )
    );
$function$;

revoke all on function public.game_all_matches_scored(uuid) from public, anon;
grant execute on function public.game_all_matches_scored(uuid) to authenticated;

create or replace function public.complete_game_when_all_matches_scored()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if new.status = 'COMPLETED'
     and (tg_op = 'INSERT' or old.status is distinct from new.status)
     and public.game_all_matches_scored(new.game_id) then
    perform public.complete_games(array[new.game_id]);
  end if;
  return new;
end;
$function$;

drop trigger if exists trg_complete_game_when_all_matches_scored on public.tournament_matches;
create trigger trg_complete_game_when_all_matches_scored
  after insert or update of status on public.tournament_matches
  for each row execute function public.complete_game_when_all_matches_scored();

-- Cron: past end time (unchanged rule, incl. a booking that runs later) OR
-- every match scored.
create or replace function public.expire_past_games()
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_expiring_ids uuid[];
begin
  select array_agg(g.id) into v_expiring_ids
  from public.games g
  where g.deleted_at is null
    and g.status in ('OPEN', 'FULL', 'ONGOING')
    and (
      greatest(
        (coalesce(g.end_date, g.game_date) + g.end_time) at time zone 'Asia/Karachi',
        coalesce(
          (select max(b.end_time) from public.bookings b where b.game_id = g.id and b.status <> 'CANCELLED'),
          (coalesce(g.end_date, g.game_date) + g.end_time) at time zone 'Asia/Karachi'
        )
      ) < now()
      or public.game_all_matches_scored(g.id)
    );

  if v_expiring_ids is not null then
    perform public.complete_games(v_expiring_ids);
  end if;
end;
$function$;

-- Catch up games whose matches were all scored before this rule existed.
select public.expire_past_games();
