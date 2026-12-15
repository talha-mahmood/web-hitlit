-- Rating badges on player icons: matches played / won for many players in
-- one call (the app batches every avatar on screen into a single request).
-- Same source as the player's own rating (get_player_public_stats /
-- get_top_players: match_results, all sports), so the badge always equals
-- the rating on their profile. Only counts are returned, nothing private.

create or replace function public.get_player_ratings(p_user_ids uuid[])
returns table(user_id uuid, matches_played integer, matches_won integer)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select
    u.id,
    count(mr.id)::int,
    (count(mr.id) filter (where mr.result = 'WON'))::int
  from (select distinct unnest(p_user_ids[1:500]) as id) u
  left join public.match_results mr on mr.user_id = u.id
  group by u.id;
$function$;

grant execute on function public.get_player_ratings(uuid[]) to authenticated;
