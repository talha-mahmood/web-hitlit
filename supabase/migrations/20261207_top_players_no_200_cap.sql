-- Find Players / Top Players search couldn't find newer players.
--
-- get_top_players returned only the top 200 players (p_limit default 200),
-- and the app searches by name / player ID inside that list on the device.
-- Once the app passed 200 players, everyone ranked below 200 (new players
-- with no games yet) could never be found by name or ID.
--
-- The app never passes p_limit, so raising the default fixes search on every
-- installed build without an app update. Same columns, same order, same
-- filters as before; only the default limit changes.

create or replace function public.get_top_players(p_sport_id uuid default null::uuid, p_limit integer default 100000)
 returns table(user_id uuid, full_name text, avatar text, city text, skill_level skill_level_type, user_code text, games_played integer, tournaments_played integer, games_hosted integer, hours_played numeric, matches_played integer, matches_won integer)
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  return query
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
  )
  select
    p.id,
    p.full_name,
    p.avatar,
    p.city,
    p.skill_level,
    p.user_code,
    coalesce(agg.games_played, 0),
    coalesce(agg.tournaments_played, 0),
    coalesce(agg.games_hosted, 0),
    round(coalesce(agg.hours_played, 0), 1),
    coalesce(ms.matches_played, 0),
    coalesce(ms.matches_won, 0)
  from public.profiles p
  left join agg on agg.uid = p.id
  left join match_stats ms on ms.uid = p.id
  where p.deleted_at is null
    and (p_sport_id is null or agg.games_played > 0 or coalesce(ms.matches_played, 0) > 0)
  order by
    (0.7 * case when coalesce(ms.matches_played, 0) > 0
                then least(100.0, ms.matches_won::numeric / ms.matches_played * 100)
                else 0 end
     + 0.3 * least(100, coalesce(ms.matches_played, 0))) desc,
    coalesce(ms.matches_played, 0) desc,
    coalesce(agg.games_played, 0) desc,
    p.full_name asc nulls last
  limit p_limit;
end;
$function$;
