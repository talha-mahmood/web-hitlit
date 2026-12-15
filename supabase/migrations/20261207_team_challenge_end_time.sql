-- Send Challenge now picks an end time as well as a start time (same Start
-- Time / End Time picker as Create Game).
--
-- * team_challenges / team_fixtures get a nullable scheduled_end_at.
-- * send_team_challenge takes an optional p_scheduled_end_at (default null),
--   so older app builds that don't send it keep working unchanged. The old
--   8-argument version is replaced (not overloaded) so PostgREST never has
--   two candidates to choose between.
-- * respond_to_team_challenge copies the end time onto the fixture.
-- * ensure_team_fixture_game uses the real end time for the game it creates
--   (falls back to start + 2 hours, as before, when there is none).

alter table public.team_challenges add column if not exists scheduled_end_at timestamptz;
alter table public.team_fixtures add column if not exists scheduled_end_at timestamptz;

drop function if exists public.send_team_challenge(uuid, uuid, text, timestamp with time zone, text, uuid, uuid, integer);

create or replace function public.send_team_challenge(
  p_sender_squad_id uuid,
  p_receiver_squad_id uuid,
  p_venue text,
  p_scheduled_at timestamp with time zone,
  p_match_format text,
  p_idempotency_key uuid,
  p_sport_id uuid,
  p_total_players integer,
  p_scheduled_end_at timestamp with time zone default null
)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public', 'auth'
as $function$
declare
  v_challenge_id uuid;
  v_manager record;
  v_sport_name text;
begin
  if auth.uid() is null then raise exception 'Sign in to send a team challenge'; end if;
  if p_sender_squad_id = p_receiver_squad_id then raise exception 'Choose another team'; end if;
  if not public.is_squad_manager(p_sender_squad_id) then raise exception 'Only a team owner or host can send challenges'; end if;
  if p_scheduled_at is null or p_scheduled_at <= now() then raise exception 'Choose a future match date and time'; end if;
  if p_scheduled_end_at is not null and (p_scheduled_end_at <= p_scheduled_at or p_scheduled_end_at > p_scheduled_at + interval '24 hours') then
    raise exception 'Choose an end time after the start time';
  end if;
  if p_venue is null or length(btrim(p_venue)) < 2 or length(btrim(p_venue)) > 160 then raise exception 'Enter a valid venue'; end if;
  if p_idempotency_key is null then raise exception 'Missing request key'; end if;
  if p_total_players is null or p_total_players < 1 or p_total_players > 20 then raise exception 'Enter a valid number of total players (1-20)'; end if;

  select lower(name) into v_sport_name from public.sports where id = p_sport_id and deleted_at is null;
  if v_sport_name is null then raise exception 'This sport is not available for challenges'; end if;
  if not exists (
    select 1 from public.squads s
    where s.id = p_sender_squad_id and s.group_type = 'team' and s.deleted_at is null and s.sport_id = p_sport_id
  ) then raise exception 'Choose a team in the selected sport that you manage'; end if;
  if not exists (
    select 1 from public.squads s
    where s.id = p_receiver_squad_id and s.group_type = 'team' and s.deleted_at is null and s.sport_id = p_sport_id
  ) then raise exception 'The opponent must be an active team in the same sport'; end if;

  if not (
    (v_sport_name = 'football' and p_match_format in ('5v5','7v7','11v11'))
    or (v_sport_name in ('hard ball','tape ball','outdoor cricket','cricket') and p_match_format in ('T10','T20','ODI','Club'))
    or (v_sport_name = 'padel' and p_match_format in ('SINGLES','DOUBLES','BEST_OF_1','BEST_OF_3','BEST_OF_3_MATCH_TIEBREAK'))
    or (v_sport_name = 'tennis' and p_match_format in ('SINGLES','DOUBLES','BEST_OF_1','BEST_OF_3'))
    or (v_sport_name in ('badminton','pickleball','table tennis') and p_match_format in ('SINGLES','DOUBLES'))
  ) then raise exception 'This match format is not supported for %', v_sport_name; end if;

  select id into v_challenge_id from public.team_challenges
  where sender_squad_id = p_sender_squad_id and idempotency_key = p_idempotency_key;
  if v_challenge_id is not null then return v_challenge_id; end if;

  if exists (
    select 1 from public.team_challenges
    where sender_squad_id = p_sender_squad_id and receiver_squad_id = p_receiver_squad_id and status = 'pending'
  ) then
    raise exception 'You already have a pending challenge to this team — wait for them to respond before sending another.';
  end if;

  select id into v_challenge_id from public.team_challenges
  where sender_squad_id = p_sender_squad_id and receiver_squad_id = p_receiver_squad_id
    and scheduled_at = p_scheduled_at and status = 'pending';
  if v_challenge_id is not null then return v_challenge_id; end if;

  begin
    insert into public.team_challenges (
      sender_squad_id, receiver_squad_id, created_by, venue, scheduled_at, scheduled_end_at,
      match_format, idempotency_key, sport_id, total_players
    ) values (
      p_sender_squad_id, p_receiver_squad_id, auth.uid(), btrim(p_venue),
      p_scheduled_at, p_scheduled_end_at, p_match_format, p_idempotency_key, p_sport_id, p_total_players
    ) returning id into v_challenge_id;
  exception when unique_violation then
    select id into v_challenge_id from public.team_challenges
    where sender_squad_id = p_sender_squad_id and idempotency_key = p_idempotency_key;
    if v_challenge_id is null then
      select id into v_challenge_id from public.team_challenges
      where sender_squad_id = p_sender_squad_id and receiver_squad_id = p_receiver_squad_id
        and scheduled_at = p_scheduled_at and status = 'pending';
    end if;
    if v_challenge_id is null then raise; end if;
    return v_challenge_id;
  end;

  for v_manager in
    select s.squad_owner_id as user_id from public.squads s where s.id = p_receiver_squad_id
    union select sm.user_id from public.squad_members sm where sm.squad_id = p_receiver_squad_id
      and sm.role = 'host'::public.squad_role_type and sm.status = 'ACTIVE'::public.squad_member_status_type
  loop
    perform public.create_notification(v_manager.user_id, 'New team challenge', 'A team has challenged your team to a match.',
      'team_challenge_received', jsonb_build_object('challengeId', v_challenge_id));
  end loop;
  return v_challenge_id;
end;
$function$;

grant execute on function public.send_team_challenge(uuid, uuid, text, timestamp with time zone, text, uuid, uuid, integer, timestamp with time zone) to authenticated;

create or replace function public.respond_to_team_challenge(p_challenge_id uuid, p_accept boolean)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public', 'auth'
as $function$
declare
  v_challenge public.team_challenges%rowtype;
  v_fixture_id uuid;
  v_manager record;
begin
  if auth.uid() is null then raise exception 'Sign in to respond to a challenge'; end if;
  select * into v_challenge from public.team_challenges where id = p_challenge_id for update;
  if not found then raise exception 'Challenge not found'; end if;
  if not public.is_squad_manager(v_challenge.receiver_squad_id) then raise exception 'Only the challenged team owner or host can respond'; end if;
  if v_challenge.status <> 'pending' then
    if p_accept and v_challenge.status = 'accepted' then
      select id into v_fixture_id from public.team_fixtures where challenge_id = p_challenge_id;
      if v_fixture_id is not null then perform public.ensure_team_fixture_game(v_fixture_id); end if;
      return v_fixture_id;
    end if;
    if not p_accept and v_challenge.status = 'declined' then return null; end if;
    raise exception 'This challenge has already been answered';
  end if;
  update public.team_challenges set status = case when p_accept then 'accepted' else 'declined' end,
    responded_by = auth.uid(), responded_at = now(), updated_at = now() where id = p_challenge_id;
  if p_accept then
    insert into public.team_fixtures (challenge_id, home_squad_id, away_squad_id, venue, scheduled_at, scheduled_end_at, match_format, sport_id, total_players)
    values (v_challenge.id, v_challenge.sender_squad_id, v_challenge.receiver_squad_id,
      v_challenge.venue, v_challenge.scheduled_at, v_challenge.scheduled_end_at, v_challenge.match_format, v_challenge.sport_id, v_challenge.total_players)
    on conflict (challenge_id) do nothing returning id into v_fixture_id;
    if v_fixture_id is null then select id into v_fixture_id from public.team_fixtures where challenge_id = p_challenge_id; end if;
    perform public.ensure_team_fixture_game(v_fixture_id);
  end if;
  for v_manager in
    select s.squad_owner_id as user_id from public.squads s where s.id = v_challenge.sender_squad_id
    union select sm.user_id from public.squad_members sm where sm.squad_id = v_challenge.sender_squad_id
      and sm.role = 'host'::public.squad_role_type and sm.status = 'ACTIVE'::public.squad_member_status_type
  loop
    perform public.create_notification(v_manager.user_id,
      case when p_accept then 'Challenge accepted' else 'Challenge declined' end,
      case when p_accept then 'Your match is confirmed.' else 'The other team declined your challenge.' end,
      case when p_accept then 'team_challenge_accepted' else 'team_challenge_declined' end,
      jsonb_build_object('challengeId', v_challenge.id, 'fixtureId', v_fixture_id));
  end loop;
  if p_accept then
    for v_manager in
      select s.squad_owner_id as user_id from public.squads s where s.id = v_challenge.receiver_squad_id
      union select sm.user_id from public.squad_members sm where sm.squad_id = v_challenge.receiver_squad_id
        and sm.role = 'host'::public.squad_role_type and sm.status = 'ACTIVE'::public.squad_member_status_type
    loop
      perform public.create_notification(v_manager.user_id, 'Fixture confirmed', 'Your team match is scheduled.',
        'team_fixture_confirmed', jsonb_build_object('challengeId', v_challenge.id, 'fixtureId', v_fixture_id));
    end loop;
  end if;
  return v_fixture_id;
end;
$function$;

create or replace function public.ensure_team_fixture_game(p_fixture_id uuid)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_fixture public.team_fixtures%rowtype;
  v_home_name text;
  v_away_name text;
  v_local_ts timestamp;
  v_end_ts timestamp;
  v_required integer;
  v_game_id uuid;
  v_home_team_id uuid;
  v_away_team_id uuid;
begin
  select * into v_fixture from public.team_fixtures where id = p_fixture_id for update;
  if not found then raise exception 'Fixture not found'; end if;
  if v_fixture.game_id is not null then return v_fixture.game_id; end if;

  select name into v_home_name from public.squads where id = v_fixture.home_squad_id;
  select name into v_away_name from public.squads where id = v_fixture.away_squad_id;
  v_local_ts := v_fixture.scheduled_at at time zone 'Asia/Karachi';
  v_end_ts := coalesce(v_fixture.scheduled_end_at at time zone 'Asia/Karachi', v_local_ts + interval '2 hours');
  v_required := greatest(coalesce(v_fixture.total_players, 2), 1);

  insert into public.games (
    creator_id, sport_id, title, description, game_date, end_date, start_time, end_time,
    game_type, visibility, number_of_teams, players_per_team, max_players, min_players, custom_venue_name
  ) values (
    auth.uid(), v_fixture.sport_id,
    v_home_name || ' vs ' || v_away_name,
    'Confirmed team challenge match between ' || v_home_name || ' and ' || v_away_name || '.',
    v_local_ts::date,
    case when v_end_ts::date > v_local_ts::date then v_end_ts::date else null end,
    v_local_ts::time, v_end_ts::time,
    'REGULAR'::public.game_type_type, 'public'::public.game_visibility_type,
    2, v_required, v_required * 2, 2, v_fixture.venue
  ) returning id into v_game_id;

  insert into public.tournament_teams (game_id, name, status, sort_order, filled_by_squad_id)
  values (v_game_id, v_home_name, 'FORMING', 0, v_fixture.home_squad_id)
  returning id into v_home_team_id;
  insert into public.tournament_teams (game_id, name, status, sort_order, filled_by_squad_id)
  values (v_game_id, v_away_name, 'FORMING', 1, v_fixture.away_squad_id)
  returning id into v_away_team_id;

  insert into public.tournament_team_members (team_id, user_id, status, joined_at)
  select v_home_team_id, roster.user_id, 'JOINED', now()
  from (
    (select s.squad_owner_id as user_id, timestamptz 'epoch' as ord from public.squads s where s.id = v_fixture.home_squad_id)
    union
    (select sm.user_id, sm.joined_at as ord from public.squad_members sm
     where sm.squad_id = v_fixture.home_squad_id and sm.status = 'ACTIVE'::public.squad_member_status_type
       and sm.user_id <> (select squad_owner_id from public.squads where id = v_fixture.home_squad_id))
    order by ord
    limit v_required
  ) roster;

  insert into public.tournament_team_members (team_id, user_id, status, joined_at)
  select v_away_team_id, roster.user_id, 'JOINED', now()
  from (
    (select s.squad_owner_id as user_id, timestamptz 'epoch' as ord from public.squads s where s.id = v_fixture.away_squad_id)
    union
    (select sm.user_id, sm.joined_at as ord from public.squad_members sm
     where sm.squad_id = v_fixture.away_squad_id and sm.status = 'ACTIVE'::public.squad_member_status_type
       and sm.user_id <> (select squad_owner_id from public.squads where id = v_fixture.away_squad_id))
    order by ord
    limit v_required
  ) roster;

  update public.team_fixtures set game_id = v_game_id, updated_at = now() where id = p_fixture_id;
  return v_game_id;
end;
$function$;

notify pgrst, 'reload schema';
