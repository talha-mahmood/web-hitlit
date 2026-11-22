-- 1) Cancel a confirmed team-challenge fixture.
--    Either team's manager (owner, or an ACTIVE squad member with role
--    'host' — same rule as fetchMyOwnedSquads in the app) can call it off
--    while it's still scheduled. It marks the fixture and its challenge
--    cancelled, cancels the auto-created game, and tells the other team.
create or replace function public.cancel_team_fixture(p_fixture_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_fixture record;
  v_uid uuid := auth.uid();
  v_my_squad uuid;
  v_other_squad uuid;
  v_my_name text;
  v_other_owner uuid;
begin
  select * into v_fixture from public.team_fixtures where id = p_fixture_id for update;
  if not found then
    raise exception 'Fixture not found.';
  end if;
  if v_fixture.status <> 'scheduled' then
    raise exception 'This fixture can no longer be cancelled.';
  end if;

  select s.id into v_my_squad
    from public.squads s
    where s.id in (v_fixture.home_squad_id, v_fixture.away_squad_id)
      and (
        s.squad_owner_id = v_uid
        or exists (
          select 1 from public.squad_members m
          where m.squad_id = s.id and m.user_id = v_uid and m.status = 'ACTIVE' and m.role = 'host'
        )
      )
    limit 1;
  if v_my_squad is null then
    raise exception 'Only a manager of one of these teams can cancel the fixture.';
  end if;

  update public.team_fixtures set status = 'cancelled', updated_at = now() where id = p_fixture_id;
  update public.team_challenges set status = 'cancelled' where id = v_fixture.challenge_id;
  if v_fixture.game_id is not null then
    update public.games set status = 'CANCELLED' where id = v_fixture.game_id and status in ('OPEN', 'FULL');
  end if;

  v_other_squad := case when v_my_squad = v_fixture.home_squad_id then v_fixture.away_squad_id else v_fixture.home_squad_id end;
  select name into v_my_name from public.squads where id = v_my_squad;
  select squad_owner_id into v_other_owner from public.squads where id = v_other_squad;
  if v_other_owner is not null then
    perform public.create_notification(
      v_other_owner,
      'Fixture cancelled',
      coalesce(v_my_name, 'The other team') || ' cancelled your confirmed match.',
      'team_challenge_cancelled',
      jsonb_build_object('challengeId', v_fixture.challenge_id, 'fixtureId', v_fixture.id)
    );
  end if;
end;
$$;

grant execute on function public.cancel_team_fixture(uuid) to authenticated;

-- 2) Tell a game's host when a player joins one of its teams. Added as a
--    separate trigger so the existing notify_team_member_events keeps
--    working exactly as before (that one only notifies the joiner).
create or replace function public.notify_host_of_team_join()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_game_id uuid;
  v_game_title text;
  v_creator uuid;
  v_team_name text;
  v_player_name text;
begin
  if new.status <> 'JOINED' or new.user_id is null then
    return new;
  end if;
  select g.id, g.title, g.creator_id, t.name
    into v_game_id, v_game_title, v_creator, v_team_name
    from public.tournament_teams t
    join public.games g on g.id = t.game_id
    where t.id = new.team_id;
  -- The host adding themself (or being added) isn't news to them.
  if v_creator is null or v_creator = new.user_id then
    return new;
  end if;
  select full_name into v_player_name from public.profiles where id = new.user_id;
  perform public.create_notification(
    v_creator,
    'New player joined',
    coalesce(v_player_name, 'Someone') || ' joined team "' || coalesce(v_team_name, 'a team') || '" in "' || coalesce(v_game_title, 'your game') || '"',
    'team_member_joined',
    jsonb_build_object('gameId', v_game_id, 'teamId', new.team_id)
  );
  return new;
end;
$$;

drop trigger if exists notify_host_of_team_join on public.tournament_team_members;
create trigger notify_host_of_team_join
  after insert on public.tournament_team_members
  for each row execute function public.notify_host_of_team_join();

-- 3) Tell a player when someone follows them.
create or replace function public.notify_new_follower()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_name text;
begin
  if new.follower_id = new.followed_id then
    return new;
  end if;
  select full_name into v_name from public.profiles where id = new.follower_id;
  perform public.create_notification(
    new.followed_id,
    'New follower',
    coalesce(v_name, 'Someone') || ' started following you',
    'new_follower',
    jsonb_build_object('userId', new.follower_id)
  );
  return new;
end;
$$;

drop trigger if exists notify_new_follower on public.player_follows;
create trigger notify_new_follower
  after insert on public.player_follows
  for each row execute function public.notify_new_follower();
