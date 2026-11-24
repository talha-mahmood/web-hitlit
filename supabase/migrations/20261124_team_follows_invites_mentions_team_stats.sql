-- 2026-11-24
--   1) Followers for teams and clubs (same idea as player_follows).
--   2) Team career stats imported by a superadmin from an Excel sheet
--      (Super Admin → Import Team), same as player_imported_cricket_stats.
--   3) @tags (players / teams) in a game or tournament chat.
--   4) "Invite Team" on a game/tournament team card: the host invites an
--      app team into one specific team slot; that team's owner/host accepts
--      and the team is added (and approved) automatically.
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1) Team / club followers
-- ---------------------------------------------------------------------------
create table if not exists public.squad_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  squad_id uuid not null references public.squads(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, squad_id)
);

create index if not exists squad_follows_squad_idx on public.squad_follows (squad_id);

alter table public.squad_follows enable row level security;

drop policy if exists squad_follows_select on public.squad_follows;
create policy squad_follows_select on public.squad_follows
  for select to authenticated using (true);

drop policy if exists squad_follows_insert on public.squad_follows;
create policy squad_follows_insert on public.squad_follows
  for insert to authenticated with check (follower_id = auth.uid());

drop policy if exists squad_follows_delete on public.squad_follows;
create policy squad_follows_delete on public.squad_follows
  for delete to authenticated using (follower_id = auth.uid());

grant select, insert, delete on public.squad_follows to authenticated;

-- Tell the team/club owner when someone follows it.
create or replace function public.notify_new_squad_follower()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_owner uuid;
  v_squad_name text;
  v_group_type text;
  v_name text;
begin
  select squad_owner_id, name, group_type into v_owner, v_squad_name, v_group_type
    from public.squads where id = new.squad_id;
  if v_owner is null or v_owner = new.follower_id then
    return new;
  end if;
  select full_name into v_name from public.profiles where id = new.follower_id;
  perform public.create_notification(
    v_owner,
    'New follower',
    coalesce(v_name, 'Someone') || ' started following your ' ||
      case when v_group_type = 'club' then 'club' else 'team' end ||
      ' "' || coalesce(v_squad_name, '') || '"',
    'squad_new_follower',
    jsonb_build_object('squadId', new.squad_id)
  );
  return new;
end;
$$;

drop trigger if exists notify_new_squad_follower on public.squad_follows;
create trigger notify_new_squad_follower
  after insert on public.squad_follows
  for each row execute function public.notify_new_squad_follower();

-- ---------------------------------------------------------------------------
-- 2) Imported team stats (Super Admin → Import Team)
-- ---------------------------------------------------------------------------
-- One row per (team, Hard Ball / Tape Ball). Re-importing replaces the row.
-- These numbers are merged on top of the team's own scored matches on the
-- team's Statistics → TEAM → Overview tab only.
create table if not exists public.squad_imported_cricket_stats (
  id uuid primary key default gen_random_uuid(),
  squad_id uuid not null references public.squads(id) on delete cascade,
  sport_id uuid not null references public.sports(id) on delete cascade,
  -- shape defined in src/lib/importedTeamStats.ts
  stats jsonb not null,
  source_file_name text,
  imported_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint squad_imported_cricket_stats_squad_sport_key unique (squad_id, sport_id)
);

create index if not exists squad_imported_cricket_stats_squad_idx
  on public.squad_imported_cricket_stats (squad_id);

alter table public.squad_imported_cricket_stats enable row level security;

drop policy if exists squad_imported_cricket_stats_select on public.squad_imported_cricket_stats;
create policy squad_imported_cricket_stats_select on public.squad_imported_cricket_stats
  for select to authenticated using (true);

drop policy if exists squad_imported_cricket_stats_insert on public.squad_imported_cricket_stats;
create policy squad_imported_cricket_stats_insert on public.squad_imported_cricket_stats
  for insert to authenticated with check (public.is_superadmin());

drop policy if exists squad_imported_cricket_stats_update on public.squad_imported_cricket_stats;
create policy squad_imported_cricket_stats_update on public.squad_imported_cricket_stats
  for update to authenticated using (public.is_superadmin()) with check (public.is_superadmin());

drop policy if exists squad_imported_cricket_stats_delete on public.squad_imported_cricket_stats;
create policy squad_imported_cricket_stats_delete on public.squad_imported_cricket_stats
  for delete to authenticated using (public.is_superadmin());

grant select, insert, update, delete on public.squad_imported_cricket_stats to authenticated;

-- ---------------------------------------------------------------------------
-- 3) @tags in game / tournament chat
-- ---------------------------------------------------------------------------
-- [{ entityType: "player" | "team", entityId, displayName, startIndex, endIndex }]
alter table public.game_messages add column if not exists mentions jsonb;

-- A tagged player is notified; a tagged team (one of this game's teams)
-- notifies each of its joined members.
create or replace function public.notify_game_message_mentions()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_title text;
  v_sender text;
  v_item jsonb;
  v_type text;
  v_id text;
  v_team_name text;
  v_notified uuid[] := '{}';
  v_uid uuid;
begin
  if new.mentions is null or jsonb_typeof(new.mentions) <> 'array' or jsonb_array_length(new.mentions) = 0 then
    return new;
  end if;
  select title into v_title from public.games where id = new.game_id;
  select full_name into v_sender from public.profiles where id = new.sender_id;

  for v_item in select * from jsonb_array_elements(new.mentions) loop
    v_type := v_item ->> 'entityType';
    v_id := v_item ->> 'entityId';
    if v_id is null or v_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      continue;
    end if;

    if v_type = 'player' then
      v_uid := v_id::uuid;
      if v_uid <> new.sender_id and not (v_uid = any(v_notified)) then
        v_notified := v_notified || v_uid;
        perform public.create_notification(
          v_uid,
          'You were tagged',
          coalesce(v_sender, 'Someone') || ' tagged you in the "' || coalesce(v_title, 'game') || '" chat',
          'game_mention',
          jsonb_build_object('gameId', new.game_id)
        );
      end if;
    elsif v_type = 'team' then
      select name into v_team_name from public.tournament_teams
        where id = v_id::uuid and game_id = new.game_id and deleted_at is null;
      if v_team_name is null then
        continue;
      end if;
      for v_uid in
        select distinct m.user_id from public.tournament_team_members m
         where m.team_id = v_id::uuid and m.status = 'JOINED' and m.deleted_at is null and m.user_id is not null
      loop
        if v_uid <> new.sender_id and not (v_uid = any(v_notified)) then
          v_notified := v_notified || v_uid;
          perform public.create_notification(
            v_uid,
            'Your team was tagged',
            coalesce(v_sender, 'Someone') || ' tagged your team "' || v_team_name || '" in the "' || coalesce(v_title, 'game') || '" chat',
            'game_mention',
            jsonb_build_object('gameId', new.game_id)
          );
        end if;
      end loop;
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists notify_game_message_mentions on public.game_messages;
create trigger notify_game_message_mentions
  after insert on public.game_messages
  for each row execute function public.notify_game_message_mentions();

-- ---------------------------------------------------------------------------
-- 4) Invite an app team into a specific team slot
-- ---------------------------------------------------------------------------
alter table public.game_squad_invites
  add column if not exists team_id uuid references public.tournament_teams(id) on delete cascade;

-- Co-hosts can invite too (the app shows the button to every game host).
drop policy if exists game_squad_invites_insert on public.game_squad_invites;
create policy game_squad_invites_insert on public.game_squad_invites for insert to public
  with check (invited_by = auth.uid() and public.is_game_host(game_id));

drop policy if exists game_squad_invites_select on public.game_squad_invites;
create policy game_squad_invites_select on public.game_squad_invites for select to public using (
  invited_by = auth.uid()
  or public.is_game_host(game_id)
  or exists (
    select 1 from public.squads s
     where s.id = game_squad_invites.squad_id
       and (s.squad_owner_id = auth.uid()
            or exists (select 1 from public.squad_members sm
                        where sm.squad_id = s.id and sm.user_id = auth.uid()
                          and sm.role = 'host'::public.squad_role_type
                          and sm.status = 'ACTIVE'::public.squad_member_status_type))
  )
);

-- Same as the current is_game_host (20261112_team_challenge_games_two_hosts),
-- plus one transaction-local switch: accept_squad_team_invite below sets
-- "hitlit.invited_team_game" to the game it is filling, so the existing
-- auto_approve_full_team / enforce_team_status_transition triggers treat
-- that accepted invite like a host-added team and approve it directly.
-- The switch only lives for that one function call's transaction.
create or replace function public.is_game_host(p_game_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and (
    exists (
      select 1
        from public.games g
       where g.id = p_game_id
         and (g.creator_id = auth.uid() or auth.uid() = any(coalesce(g.co_host_ids, '{}'::uuid[])))
    )
    or coalesce(current_setting('hitlit.invited_team_game', true), '') = p_game_id::text
  );
$$;

revoke all on function public.is_game_host(uuid) from public, anon;
grant execute on function public.is_game_host(uuid) to authenticated;

-- Same as 20261122's version, but quiet while an invited team is being
-- added in one go (the host gets one "team joined" notification instead of
-- one per player — see notify_squad_team_invite_events).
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
  if coalesce(current_setting('hitlit.invited_team_game', true), '') <> '' then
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

-- The invited team's owner (or a host) accepts: picks which of the team's
-- active members play (exactly players_per_team), plus typed-in names for
-- any spots the team can't fill itself. The slot is claimed by the team,
-- the players are added and the slot is approved — no extra host step.
create or replace function public.accept_squad_team_invite(
  p_invite_id uuid,
  p_member_user_ids uuid[],
  p_manual_names text[] default '{}'::text[]
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_invite public.game_squad_invites%rowtype;
  v_squad_owner uuid;
  v_squad_gender public.game_gender_type;
  v_squad_name text;
  v_team_game uuid;
  v_team_status public.tournament_team_status_type;
  v_team_name text;
  v_team_deleted timestamptz;
  v_required integer;
  v_game_gender public.game_gender_type;
  v_game_status public.game_status_type;
  v_members uuid[];
  v_manual text[];
  v_total integer;
  v_active integer;
  v_overlap integer;
  v_new_name text;
begin
  select * into v_invite from public.game_squad_invites where id = p_invite_id for update;
  if not found then
    raise exception 'Invite not found.';
  end if;
  if v_invite.status <> 'pending' then
    raise exception 'This invite has already been answered.';
  end if;
  if v_invite.team_id is null then
    raise exception 'This invite is not for a team slot.';
  end if;

  select squad_owner_id, gender, name into v_squad_owner, v_squad_gender, v_squad_name
    from public.squads where id = v_invite.squad_id and deleted_at is null;
  if v_squad_owner is null then
    raise exception 'Team not found.';
  end if;
  if not (v_squad_owner = auth.uid() or exists (
    select 1 from public.squad_members sm
     where sm.squad_id = v_invite.squad_id and sm.user_id = auth.uid()
       and sm.role = 'host' and sm.status = 'ACTIVE'
  )) then
    raise exception 'Only the team owner or a host can accept this invite.';
  end if;

  select game_id, status, name, deleted_at into v_team_game, v_team_status, v_team_name, v_team_deleted
    from public.tournament_teams where id = v_invite.team_id for update;
  if v_team_game is null or v_team_deleted is not null then
    raise exception 'This team slot no longer exists.';
  end if;

  select players_per_team, gender, status into v_required, v_game_gender, v_game_status
    from public.games where id = v_team_game;
  if v_game_status in ('CANCELLED', 'COMPLETED') then
    raise exception 'This game is no longer open.';
  end if;
  if v_team_status <> 'FORMING' or exists (
    select 1 from public.tournament_team_members
     where team_id = v_invite.team_id and status = 'JOINED' and deleted_at is null
  ) then
    raise exception 'This team slot has already been filled.';
  end if;
  if v_game_gender <> 'mixed' and v_squad_gender is distinct from v_game_gender then
    raise exception 'This game is open to % players only.', v_game_gender;
  end if;

  select coalesce(array_agg(distinct u), '{}') into v_members
    from unnest(coalesce(p_member_user_ids, '{}'::uuid[])) u where u is not null;
  select coalesce(array_agg(left(trim(n), 50)), '{}') into v_manual
    from unnest(coalesce(p_manual_names, '{}'::text[])) n where nullif(trim(n), '') is not null;
  v_total := cardinality(v_members) + cardinality(v_manual);

  if v_total = 0 then
    raise exception 'Select at least one player.';
  end if;
  if v_required is not null and v_total <> v_required then
    raise exception 'Select exactly % player(s) for this team.', v_required;
  end if;

  select count(*) into v_active from public.squad_members
   where squad_id = v_invite.squad_id and status = 'ACTIVE' and user_id = any(v_members);
  if v_active <> cardinality(v_members) then
    raise exception 'Every selected player must be an active member of your team.';
  end if;

  select count(*) into v_overlap
    from public.tournament_team_members ttm
    join public.tournament_teams t on t.id = ttm.team_id
   where t.game_id = v_team_game
     and t.id <> v_invite.team_id
     and t.status <> 'REJECTED'
     and t.deleted_at is null
     and ttm.status = 'JOINED'
     and ttm.deleted_at is null
     and ttm.user_id = any(v_members);
  if v_overlap > 0 then
    raise exception 'One or more selected players are already on another team in this game.';
  end if;

  perform set_config('hitlit.invited_team_game', v_team_game::text, true);

  -- Take the invited team's name unless another slot already uses it.
  v_new_name := v_team_name;
  if not exists (
    select 1 from public.tournament_teams t
     where t.game_id = v_team_game and t.id <> v_invite.team_id
       and t.deleted_at is null and t.status <> 'REJECTED'
       and lower(t.name) = lower(v_squad_name)
  ) then
    v_new_name := v_squad_name;
  end if;

  update public.tournament_teams
     set captain_id = auth.uid(),
         filled_by_squad_id = v_invite.squad_id,
         name = v_new_name
   where id = v_invite.team_id;

  insert into public.tournament_team_members (team_id, user_id, status, joined_at)
  select v_invite.team_id, u, 'JOINED', now() from unnest(v_members) u;

  insert into public.tournament_team_members (team_id, manual_name, status, joined_at)
  select v_invite.team_id, n, 'JOINED', now() from unnest(v_manual) n;

  -- Already approved by auto_approve_full_team when the slot filled up;
  -- this covers a game without a fixed team size.
  update public.tournament_teams set status = 'APPROVED'
   where id = v_invite.team_id and status <> 'APPROVED';

  update public.game_squad_invites set status = 'accepted' where id = p_invite_id;

  perform set_config('hitlit.invited_team_game', '', true);
end;
$$;

revoke all on function public.accept_squad_team_invite(uuid, uuid[], text[]) from public, anon;
grant execute on function public.accept_squad_team_invite(uuid, uuid[], text[]) to authenticated;

-- Invite sent → every member of the invited team is told (its owner/hosts
-- can accept from the team's Manage tab). Accepted / declined → the host
-- who sent it is told.
create or replace function public.notify_squad_team_invite_events()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_game_title text;
  v_squad_name text;
  v_owner uuid;
  v_inviter text;
  v_uid uuid;
begin
  if new.team_id is null then
    return new;
  end if;
  select title into v_game_title from public.games where id = new.game_id;
  select name, squad_owner_id into v_squad_name, v_owner from public.squads where id = new.squad_id;

  if tg_op = 'INSERT' then
    select full_name into v_inviter from public.profiles where id = new.invited_by;
    for v_uid in
      select v_owner where v_owner is not null
      union
      select sm.user_id from public.squad_members sm
       where sm.squad_id = new.squad_id and sm.status = 'ACTIVE' and sm.user_id is not null
    loop
      perform public.create_notification(
        v_uid,
        'Team invite',
        coalesce(v_inviter, 'A host') || ' invited your team "' || coalesce(v_squad_name, '') || '" to play in "' || coalesce(v_game_title, 'a game') || '"',
        'squad_team_invite',
        jsonb_build_object('squadId', new.squad_id, 'gameId', new.game_id, 'inviteId', new.id)
      );
    end loop;
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status in ('accepted', 'declined') then
    perform public.create_notification(
      new.invited_by,
      case when new.status = 'accepted' then 'Team invite accepted' else 'Team invite declined' end,
      '"' || coalesce(v_squad_name, 'The team') || '" ' ||
        case when new.status = 'accepted' then 'accepted your invite and joined "' else 'declined your invite to "' end ||
        coalesce(v_game_title, 'your game') || '"',
      case when new.status = 'accepted' then 'squad_team_invite_accepted' else 'squad_team_invite_declined' end,
      jsonb_build_object('gameId', new.game_id)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists notify_squad_team_invite_events on public.game_squad_invites;
create trigger notify_squad_team_invite_events
  after insert or update on public.game_squad_invites
  for each row execute function public.notify_squad_team_invite_events();

notify pgrst, 'reload schema';
