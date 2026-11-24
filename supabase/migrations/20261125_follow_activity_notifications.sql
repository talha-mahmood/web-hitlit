-- 2026-11-25 — tell followers about the activity of who/what they follow.
-- (Community Chat posts by a followed player already notify followers —
--  notify_followers_of_community_post, unchanged.)
--
-- Followed PLAYER:
--   • creates a public game or tournament
--   • creates an event
--   • creates a team / club / training camp / group
--   • joins a team in a game or tournament
-- Followed TEAM / CLUB (squad_follows, 20261124):
--   • a new member joins it
--   • it is added to a game or tournament (fills a team slot)
--
-- All use notification type 'followed_activity'. Needs 20261124 first.
-- Safe to run more than once.

-- Followers of a player, minus the player themself.
create or replace function public.notify_player_followers(
  p_user_id uuid,
  p_title text,
  p_body text,
  p_data jsonb
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_follower uuid;
begin
  if p_user_id is null then
    return;
  end if;
  for v_follower in
    select follower_id from public.player_follows where followed_id = p_user_id
  loop
    if v_follower <> p_user_id then
      perform public.create_notification(v_follower, p_title, p_body, 'followed_activity', p_data);
    end if;
  end loop;
end;
$$;

-- Followers of a team/club, minus whoever caused the activity.
create or replace function public.notify_squad_followers(
  p_squad_id uuid,
  p_actor uuid,
  p_title text,
  p_body text,
  p_data jsonb
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_follower uuid;
begin
  if p_squad_id is null then
    return;
  end if;
  for v_follower in
    select follower_id from public.squad_follows where squad_id = p_squad_id
  loop
    if p_actor is null or v_follower <> p_actor then
      perform public.create_notification(v_follower, p_title, p_body, 'followed_activity', p_data);
    end if;
  end loop;
end;
$$;

revoke all on function public.notify_player_followers(uuid, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.notify_squad_followers(uuid, uuid, text, text, jsonb) from public, anon, authenticated;

-- Where a game notification opens: the Hub for tournaments and team-based
-- games (same as tapping their card), the game page otherwise.
create or replace function public.followed_game_target(p_game_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  select case
    when g.game_type = 'TOURNAMENT' or g.number_of_teams is not null
      then jsonb_build_object('hubGameId', g.id)
    else jsonb_build_object('gameId', g.id)
  end
  from public.games g where g.id = p_game_id;
$$;

revoke all on function public.followed_game_target(uuid) from public, anon, authenticated;

-- ── followed player creates a game / tournament ───────────────────────────
create or replace function public.notify_followers_game_created()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_name text;
  v_sport text;
  v_kind text;
begin
  if new.visibility <> 'public' or new.deleted_at is not null or new.status = 'CANCELLED' then
    return new;
  end if;
  select full_name into v_name from public.profiles where id = new.creator_id;
  select name into v_sport from public.sports where id = new.sport_id;
  v_kind := case when new.game_type = 'TOURNAMENT' then 'tournament' else 'game' end;
  perform public.notify_player_followers(
    new.creator_id,
    coalesce(v_name, 'Someone') || ' created a new ' || v_kind,
    '"' || coalesce(new.title, '') || '"' || coalesce(' · ' || v_sport, ''),
    coalesce(public.followed_game_target(new.id), jsonb_build_object('gameId', new.id))
  );
  return new;
end;
$$;

drop trigger if exists notify_followers_game_created on public.games;
create trigger notify_followers_game_created
  after insert on public.games
  for each row execute function public.notify_followers_game_created();

-- ── followed player creates an event ──────────────────────────────────────
create or replace function public.notify_followers_event_created()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_name text;
begin
  if new.deleted_at is not null then
    return new;
  end if;
  select full_name into v_name from public.profiles where id = new.event_owner_id;
  perform public.notify_player_followers(
    new.event_owner_id,
    coalesce(v_name, 'Someone') || ' created a new event',
    '"' || coalesce(new.name, '') || '"',
    jsonb_build_object('eventId', new.id)
  );
  return new;
end;
$$;

drop trigger if exists notify_followers_event_created on public.events;
create trigger notify_followers_event_created
  after insert on public.events
  for each row execute function public.notify_followers_event_created();

-- ── followed player creates a team / club / training camp / group ─────────
create or replace function public.notify_followers_squad_created()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_name text;
  v_kind text;
begin
  if new.deleted_at is not null then
    return new;
  end if;
  select full_name into v_name from public.profiles where id = new.squad_owner_id;
  v_kind := case new.group_type
    when 'team' then 'team'
    when 'club' then 'club'
    when 'training_camp' then 'training camp'
    else 'group'
  end;
  perform public.notify_player_followers(
    new.squad_owner_id,
    coalesce(v_name, 'Someone') || ' created a new ' || v_kind,
    '"' || coalesce(new.name, '') || '"',
    jsonb_build_object('squadId', new.id)
  );
  return new;
end;
$$;

drop trigger if exists notify_followers_squad_created on public.squads;
create trigger notify_followers_squad_created
  after insert on public.squads
  for each row execute function public.notify_followers_squad_created();

-- ── followed player joins a team in a game / tournament ───────────────────
create or replace function public.notify_followers_team_joined()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_name text;
  v_team text;
  v_game_id uuid;
  v_title text;
  v_visibility text;
begin
  if new.user_id is null or new.status <> 'JOINED' or new.deleted_at is not null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'JOINED' then
    return new;
  end if;
  select t.name, g.id, g.title, g.visibility::text into v_team, v_game_id, v_title, v_visibility
    from public.tournament_teams t join public.games g on g.id = t.game_id
   where t.id = new.team_id;
  if v_game_id is null or v_visibility <> 'public' then
    return new;
  end if;
  select full_name into v_name from public.profiles where id = new.user_id;
  perform public.notify_player_followers(
    new.user_id,
    coalesce(v_name, 'Someone') || ' joined a team',
    'Playing for "' || coalesce(v_team, 'a team') || '" in "' || coalesce(v_title, 'a game') || '"',
    coalesce(public.followed_game_target(v_game_id), jsonb_build_object('gameId', v_game_id))
  );
  return new;
end;
$$;

drop trigger if exists notify_followers_team_joined on public.tournament_team_members;
create trigger notify_followers_team_joined
  after insert or update on public.tournament_team_members
  for each row execute function public.notify_followers_team_joined();

-- ── followed team / club gets a new member ────────────────────────────────
create or replace function public.notify_followers_squad_member_joined()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_member text;
  v_squad text;
  v_kind text;
begin
  if new.status <> 'ACTIVE' or new.user_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'ACTIVE' then
    return new;
  end if;
  select name, case when group_type = 'club' then 'club' else 'team' end into v_squad, v_kind
    from public.squads where id = new.squad_id and deleted_at is null and group_type in ('team', 'club');
  if v_squad is null then
    return new;
  end if;
  select full_name into v_member from public.profiles where id = new.user_id;
  perform public.notify_squad_followers(
    new.squad_id,
    new.user_id,
    v_squad || ' has a new member',
    coalesce(v_member, 'Someone') || ' joined the ' || v_kind,
    jsonb_build_object('squadId', new.squad_id)
  );
  return new;
end;
$$;

drop trigger if exists notify_followers_squad_member_joined on public.squad_members;
create trigger notify_followers_squad_member_joined
  after insert or update on public.squad_members
  for each row execute function public.notify_followers_squad_member_joined();

-- ── followed team / club is added to a game / tournament ──────────────────
create or replace function public.notify_followers_squad_entered_game()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_squad text;
  v_title text;
  v_kind text;
  v_visibility text;
begin
  if new.filled_by_squad_id is null or old.filled_by_squad_id is not distinct from new.filled_by_squad_id then
    return new;
  end if;
  select name into v_squad from public.squads
   where id = new.filled_by_squad_id and deleted_at is null and group_type in ('team', 'club');
  if v_squad is null then
    return new;
  end if;
  select title, case when game_type = 'TOURNAMENT' then 'tournament' else 'game' end, visibility::text
    into v_title, v_kind, v_visibility
    from public.games where id = new.game_id;
  if v_visibility is distinct from 'public' then
    return new;
  end if;
  perform public.notify_squad_followers(
    new.filled_by_squad_id,
    auth.uid(),
    v_squad || ' entered a ' || v_kind,
    'Playing in "' || coalesce(v_title, 'a game') || '"',
    coalesce(public.followed_game_target(new.game_id), jsonb_build_object('gameId', new.game_id))
  );
  return new;
end;
$$;

drop trigger if exists notify_followers_squad_entered_game on public.tournament_teams;
create trigger notify_followers_squad_entered_game
  after update on public.tournament_teams
  for each row execute function public.notify_followers_squad_entered_game();
