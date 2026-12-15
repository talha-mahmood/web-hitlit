-- "Tournament scoring started" was sent for every game whose matches live in
-- tournament_matches — including regular 2-team games and games created from
-- an accepted team challenge. Now the title/body follow games.game_type:
-- TOURNAMENT → "Tournament scoring started", anything else → "Game scoring
-- started". Recipients and trigger timing are unchanged. Safe to re-run.

create or replace function public.notify_tournament_scoring_started()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_users uuid[];
  v_title text;
  v_user uuid;
  v_has_match boolean;
  v_is_tournament boolean;
begin
  v_has_match := new.cricket_match_id is not null or new.football_match_id is not null
    or new.padel_match_id is not null or new.pickleball_match_id is not null
    or new.tennis_match_id is not null or new.badminton_match_id is not null
    or new.table_tennis_match_id is not null or new.status = 'IN_PROGRESS';
  if not v_has_match then return new; end if;

  if tg_op = 'UPDATE' and (
    old.cricket_match_id is not null or old.football_match_id is not null
    or old.padel_match_id is not null or old.pickleball_match_id is not null
    or old.tennis_match_id is not null or old.badminton_match_id is not null
    or old.table_tennis_match_id is not null or old.status = 'IN_PROGRESS'
  ) then
    return new;
  end if;

  select coalesce(array_agg(distinct recipients.user_id), '{}'::uuid[])
    into v_users
    from (
      select ttm.user_id
        from public.tournament_teams tt
        join public.tournament_team_members ttm on ttm.team_id = tt.id
       where tt.game_id = new.game_id and ttm.status = 'JOINED' and ttm.user_id is not null
      union
      select gp.user_id from public.game_players gp
       where gp.game_id = new.game_id and gp.status = 'JOINED' and gp.user_id is not null
      union
      select g.creator_id from public.games g where g.id = new.game_id
    ) recipients
   where recipients.user_id is not null;

  select g.game_type = 'TOURNAMENT', nullif(trim(g.title), '')
    into v_is_tournament, v_title
    from public.games g where g.id = new.game_id;
  v_is_tournament := coalesce(v_is_tournament, false);

  foreach v_user in array coalesce(v_users, '{}'::uuid[]) loop
    perform public.create_notification(
      v_user,
      case when v_is_tournament then 'Tournament scoring started' else 'Game scoring started' end,
      'Scoring has started for '
        || coalesce(v_title, case when v_is_tournament then 'your tournament' else 'your game' end) || '.',
      'scoring_started',
      jsonb_build_object('eventCategory', 'scoring_started', 'gameId', new.game_id, 'tournamentMatchId', new.id)
    );
  end loop;
  return new;
end;
$$;
