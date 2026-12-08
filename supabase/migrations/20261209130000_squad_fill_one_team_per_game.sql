-- "Add Team" (squad_fill_tournament_team) — fixes for games created "as a
-- Team" as well as tournaments:
--
-- 1. The same team could be added to BOTH slots of one game/tournament.
--    The older 3-argument version of this function blocked that, but the
--    current 4-argument version lost the check, so the second add got past
--    every check and then failed on tournament_teams_name_unique_per_game
--    (the slot is renamed to the team's name), showing the wrong error
--    ("already registered in this tournament"). The check is back.
-- 2. A different team with the same name as one already in the game now
--    gets a clear message instead of the raw unique-constraint error.
-- 3. Every message says "game" or "tournament" to match where it's used
--    (it always said "tournament", even inside a regular game).
-- 4. The unused 3-argument version is dropped — the app always calls the
--    4-argument one, and keeping both makes the call ambiguous.

drop function if exists public.squad_fill_tournament_team(uuid, uuid, uuid[]);

create or replace function public.squad_fill_tournament_team(
  p_team_id uuid,
  p_squad_id uuid,
  p_member_user_ids uuid[],
  p_team_name text default null
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_is_owner boolean;
  v_squad_owner_id uuid;
  v_game_id uuid;
  v_game_type text;
  v_noun text;
  v_game_gender public.game_gender_type;
  v_squad_gender public.game_gender_type;
  v_required int;
  v_active_count int;
  v_selected_count int;
  v_claimed uuid;
  v_overlap_count int;
  v_new_name text;
begin
  select squad_owner_id, gender into v_squad_owner_id, v_squad_gender
    from public.squads where id = p_squad_id;

  v_is_owner := (v_squad_owner_id = auth.uid()) or exists (
    select 1 from public.squad_members sm
    where sm.squad_id = p_squad_id and sm.user_id = auth.uid() and sm.role = 'host' and sm.status = 'ACTIVE'
  );
  if not coalesce(v_is_owner, false) then
    raise exception 'Only the team owner or a host can add this team.';
  end if;

  select game_id into v_game_id from public.tournament_teams where id = p_team_id;
  if v_game_id is null then
    raise exception 'Team not found.';
  end if;

  select players_per_team, gender, game_type::text
    into v_required, v_game_gender, v_game_type
    from public.games where id = v_game_id;
  v_noun := case when v_game_type = 'TOURNAMENT' then 'tournament' else 'game' end;

  -- One team can only take one slot in a game/tournament.
  if exists (
    select 1 from public.tournament_teams
    where game_id = v_game_id
      and filled_by_squad_id = p_squad_id
      and id <> p_team_id
      and status <> 'REJECTED'
      and deleted_at is null
  ) then
    raise exception 'This team has already been added to this %. Please add a different team.', v_noun;
  end if;

  if v_game_gender <> 'mixed' and v_squad_gender <> v_game_gender then
    raise exception 'This % is open to % players only — add a % team.', v_noun, v_game_gender, v_game_gender;
  end if;

  v_selected_count := coalesce(array_length(p_member_user_ids, 1), 0);

  if v_required is null or v_selected_count <> v_required then
    raise exception 'Select exactly % team member(s) to add this team.', coalesce(v_required, 0);
  end if;

  if v_selected_count <> (select count(distinct u) from unnest(p_member_user_ids) u) then
    raise exception 'Duplicate members selected.';
  end if;

  select count(*) into v_active_count
  from public.squad_members
  where squad_id = p_squad_id and status = 'ACTIVE' and user_id = any(p_member_user_ids);

  if v_active_count <> v_required then
    raise exception 'Every selected member must be an active member of the team.';
  end if;

  select count(*) into v_overlap_count
  from public.tournament_team_members ttm
  join public.tournament_teams t on t.id = ttm.team_id
  where t.game_id = v_game_id
    and t.id <> p_team_id
    and t.status <> 'REJECTED'
    and ttm.status = 'JOINED'
    and ttm.user_id = any(p_member_user_ids);

  if v_overlap_count > 0 then
    raise exception 'One or more selected players are already on another team in this %.', v_noun;
  end if;

  -- A different team already using this name in the same game/tournament.
  v_new_name := nullif(trim(p_team_name), '');
  if v_new_name is not null and exists (
    select 1 from public.tournament_teams
    where game_id = v_game_id
      and id <> p_team_id
      and status <> 'REJECTED'
      and deleted_at is null
      and lower(name) = lower(v_new_name)
  ) then
    raise exception 'A team named "%" is already in this %. Rename your team and try again.', v_new_name, v_noun;
  end if;

  update public.tournament_teams
  set captain_id = auth.uid(),
      filled_by_squad_id = p_squad_id,
      name = coalesce(v_new_name, name)
  where id = p_team_id and captain_id is null
  returning id into v_claimed;

  if v_claimed is null then
    raise exception 'This team slot has already been taken.';
  end if;

  insert into public.tournament_team_members (team_id, user_id, status, joined_at)
  select p_team_id, u, 'JOINED', now() from unnest(p_member_user_ids) u;
end;
$function$;

grant execute on function public.squad_fill_tournament_team(uuid, uuid, uuid[], text) to authenticated;

-- ── Same "game" / "tournament" wording for the other team checks ─────────
-- These run for games created "as a Team" too, but always said
-- "tournament". Logic is unchanged apart from the wording, except
-- squad_add_members_to_team, which also gets the one-slot-per-team check
-- (it could otherwise attach a team already holding one side to the other).

create or replace function public.enforce_team_capacity()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_number_of_teams integer;
  v_active_count integer;
  v_game_type text;
begin
  select number_of_teams, game_type::text into v_number_of_teams, v_game_type
    from public.games where id = new.game_id;

  if v_number_of_teams is not null then
    select count(*) into v_active_count
      from public.tournament_teams
      where game_id = new.game_id and status <> 'REJECTED' and deleted_at is null;

    if v_active_count >= v_number_of_teams then
      raise exception 'This % already has its maximum number of teams (%).',
        case when v_game_type = 'TOURNAMENT' then 'tournament' else 'game' end, v_number_of_teams;
    end if;
  end if;

  return new;
end;
$function$;

create or replace function public.enforce_single_team_per_tournament()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_game_id uuid;
  v_existing_count int;
  v_game_type text;
begin
  if new.status in ('PENDING', 'JOINED') then
    select game_id into v_game_id from public.tournament_teams where id = new.team_id;

    select count(*) into v_existing_count
    from public.tournament_team_members ttm
    join public.tournament_teams tt on tt.id = ttm.team_id
    where tt.game_id = v_game_id
      and tt.status <> 'REJECTED'
      and ttm.user_id = new.user_id
      and ttm.status in ('PENDING', 'JOINED')
      and ttm.team_id <> new.team_id;

    if v_existing_count > 0 then
      select game_type::text into v_game_type from public.games where id = v_game_id;
      raise exception 'You already have an active request or membership on another team in this %.',
        case when v_game_type = 'TOURNAMENT' then 'tournament' else 'game' end;
    end if;
  end if;
  return new;
end;
$function$;

create or replace function public.squad_add_members_to_team(p_team_id uuid, p_squad_id uuid, p_member_user_ids uuid[])
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_squad_owner_id uuid;
  v_squad_gender public.game_gender_type;
  v_is_authorized boolean;
  v_game_id uuid;
  v_game_gender public.game_gender_type;
  v_game_type text;
  v_noun text;
  v_required int;
  v_current_joined int;
  v_selected_count int;
  v_active_count int;
  v_overlap_count int;
  v_captain_id uuid;
  v_filled_by uuid;
  v_new_members uuid[];
begin
  select squad_owner_id, gender into v_squad_owner_id, v_squad_gender
    from public.squads where id = p_squad_id;

  v_is_authorized := (v_squad_owner_id = auth.uid()) or exists (
    select 1 from public.squad_members sm
    where sm.squad_id = p_squad_id and sm.user_id = auth.uid() and sm.role = 'host' and sm.status = 'ACTIVE'
  );
  if not coalesce(v_is_authorized, false) then
    raise exception 'Only the team owner or a host can add its members to a team.';
  end if;

  select game_id, captain_id, filled_by_squad_id into v_game_id, v_captain_id, v_filled_by
    from public.tournament_teams where id = p_team_id and deleted_at is null;
  if v_game_id is null then
    raise exception 'Team not found.';
  end if;

  select players_per_team, gender, game_type::text into v_required, v_game_gender, v_game_type
    from public.games where id = v_game_id;
  v_noun := case when v_game_type = 'TOURNAMENT' then 'tournament' else 'game' end;

  if v_game_gender <> 'mixed' and v_squad_gender <> v_game_gender then
    raise exception 'This % is open to % players only — a % team can''t be added.', v_noun, v_game_gender, v_game_gender;
  end if;

  -- This call would link the team to this slot — one slot per team.
  if v_filled_by is null and exists (
    select 1 from public.tournament_teams
    where game_id = v_game_id
      and filled_by_squad_id = p_squad_id
      and id <> p_team_id
      and status <> 'REJECTED'
      and deleted_at is null
  ) then
    raise exception 'This team has already been added to this %. Please add a different team.', v_noun;
  end if;

  -- Only the members not already JOINED on this team, so a double-tap or an
  -- already-joined pick is a safe no-op instead of a duplicate-row error.
  select array_agg(distinct u) into v_new_members
  from unnest(p_member_user_ids) u
  where not exists (
    select 1 from public.tournament_team_members ttm
    where ttm.team_id = p_team_id and ttm.user_id = u and ttm.status = 'JOINED'
  );

  v_selected_count := coalesce(array_length(v_new_members, 1), 0);
  if v_selected_count = 0 then
    return;
  end if;

  select count(*) into v_current_joined
  from public.tournament_team_members
  where team_id = p_team_id and status = 'JOINED';

  if v_required is not null and v_current_joined + v_selected_count > v_required then
    raise exception 'Only % open slot(s) left on this team.', greatest(v_required - v_current_joined, 0);
  end if;

  select count(*) into v_active_count
  from public.squad_members
  where squad_id = p_squad_id and status = 'ACTIVE' and user_id = any(v_new_members);

  if v_active_count <> v_selected_count then
    raise exception 'Every selected member must be an active member of the team.';
  end if;

  select count(*) into v_overlap_count
  from public.tournament_team_members ttm
  join public.tournament_teams t on t.id = ttm.team_id
  where t.game_id = v_game_id
    and t.id <> p_team_id
    and t.status <> 'REJECTED'
    and ttm.status = 'JOINED'
    and ttm.user_id = any(v_new_members);

  if v_overlap_count > 0 then
    raise exception 'One or more selected players are already on another team in this %.', v_noun;
  end if;

  if v_captain_id is null then
    update public.tournament_teams
    set captain_id = auth.uid(), filled_by_squad_id = coalesce(filled_by_squad_id, p_squad_id)
    where id = p_team_id;
  end if;

  insert into public.tournament_team_members (team_id, user_id, status, joined_at)
  select p_team_id, u, 'JOINED', now() from unnest(v_new_members) u;
end;
$function$;
