-- ============================================================================
-- Find Players: one page at a time.
--
-- get_top_players returns EVERY profile with its stats in one go, and the app
-- then makes a second request for everyone's follower count. This returns
-- just one page (e.g. 20 players), already ranked (same order as the app's
-- rating: 70% win share + 30% scored games, rounded), with the search applied
-- on the server and the follower count included — one small request per page.
-- A player's rank stays their real overall rank while searching.
--
-- The app falls back to get_top_players if this hasn't been run yet.
-- Safe to re-run.
-- ============================================================================

create or replace function public.get_top_players_page(
  p_sport_id uuid default null,
  p_search text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table(
  rank integer,
  user_id uuid,
  full_name text,
  avatar text,
  city text,
  skill_level skill_level_type,
  user_code text,
  games_played integer,
  tournaments_played integer,
  games_hosted integer,
  hours_played numeric,
  matches_played integer,
  matches_won integer,
  follower_count integer
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  with agg as (
    select
      gh.user_id as uid,
      count(*)::int as games_played,
      count(*) filter (where gh.game_type = 'TOURNAMENT')::int as tournaments_played,
      count(*) filter (where gh.role = 'creator')::int as games_hosted,
      coalesce(sum(
        case when gh.start_time is not null and gh.end_time is not null
          then greatest(extract(epoch from (gh.end_time - gh.start_time)) / 3600.0, 0)
          else 0
        end
      ), 0) as hours_played
    from public.game_history gh
    where p_sport_id is null or gh.sport_id = p_sport_id
    group by gh.user_id
  ),
  match_stats as (
    select
      mr.user_id as uid,
      count(*)::int as matches_played,
      count(*) filter (where mr.result = 'WON')::int as matches_won
    from public.match_results mr
    where p_sport_id is null or mr.sport_id = p_sport_id
    group by mr.user_id
  ),
  scored as (
    select
      p.id,
      p.full_name,
      p.avatar,
      p.city,
      p.skill_level,
      p.user_code,
      coalesce(agg.games_played, 0) as games_played,
      coalesce(agg.tournaments_played, 0) as tournaments_played,
      coalesce(agg.games_hosted, 0) as games_hosted,
      round(coalesce(agg.hours_played, 0), 1) as hours_played,
      coalesce(ms.matches_played, 0) as matches_played,
      coalesce(ms.matches_won, 0) as matches_won,
      (0.7 * case when coalesce(ms.matches_played, 0) > 0
                  then least(100.0, ms.matches_won::numeric / ms.matches_played * 100)
                  else 0 end
       + 0.3 * least(100, coalesce(ms.matches_played, 0))) as rating
    from public.profiles p
    left join agg on agg.uid = p.id
    left join match_stats ms on ms.uid = p.id
    where p.deleted_at is null
      and (p_sport_id is null or agg.games_played > 0 or coalesce(ms.matches_played, 0) > 0)
  ),
  ranked as (
    select
      s.*,
      (row_number() over (
        order by round(s.rating) desc, s.matches_played desc, s.rating desc,
                 s.games_played desc, s.full_name asc nulls last, s.id
      ))::int as rnk
    from scored s
  ),
  page as (
    select r.*
    from ranked r
    where coalesce(btrim(p_search), '') = ''
       or position(lower(btrim(p_search)) in lower(coalesce(r.full_name, ''))) > 0
       or position(lower(btrim(p_search)) in lower(coalesce(r.user_code, ''))) > 0
    order by r.rnk
    limit greatest(1, least(coalesce(p_limit, 20), 100))
    offset greatest(0, coalesce(p_offset, 0))
  )
  select
    pg.rnk,
    pg.id,
    pg.full_name,
    pg.avatar,
    pg.city,
    pg.skill_level,
    pg.user_code,
    pg.games_played,
    pg.tournaments_played,
    pg.games_hosted,
    pg.hours_played,
    pg.matches_played,
    pg.matches_won,
    coalesce((select count(*)::int from public.player_follows pf where pf.followed_id = pg.id), 0)
  from page pg
  order by pg.rnk;
$function$;

revoke all on function public.get_top_players_page(uuid, text, integer, integer) from public, anon;
grant execute on function public.get_top_players_page(uuid, text, integer, integer) to authenticated;

-- (game_history / match_results / player_follows already have the indexes
-- these aggregates use.)

notify pgrst, 'reload schema';
