-- Manual players with a Gmail + cricket "Total Wickets".
--
-- 1. cricket_matches.wickets_limit — More → Total Wickets in live scoring.
--    null = no custom limit (normal all-out rule).
-- 2. manual_player_identities — private Gmail ↔ typed-name records a host
--    enters for a manually added player (tournament/game team member, game
--    player, team (squad) member, or a Create New Match player). Only the
--    host who entered a Gmail can read it back; nobody else can see it.
-- 3. squad_manual_members — manual (no-account) players on a team (squad).
--    Kept separate from squad_members so squad_members.user_id stays NOT
--    NULL (lots of the app relies on it).
-- 4. claim_manual_player_identities() — called by the app after sign-in.
--    If the signed-in user's verified email is a Gmail a host entered, every
--    matching manual row becomes theirs (user_id set), they join that team
--    (squad), and — for a profile that hasn't finished onboarding yet — the
--    profile name is set to the name the host typed (so name-based cricket
--    stats line up).
--
-- Idempotent: safe to run more than once.

-- ── 1. Total Wickets ────────────────────────────────────────────────────
alter table public.cricket_matches add column if not exists wickets_limit integer;
alter table public.cricket_matches drop constraint if exists cricket_matches_wickets_limit_check;
alter table public.cricket_matches
  add constraint cricket_matches_wickets_limit_check check (wickets_limit is null or wickets_limit between 1 and 50);

-- ── 2. Gmail validation ─────────────────────────────────────────────────
create or replace function public.is_valid_gmail(p_email text)
returns boolean
language sql
immutable
as $$
  select p_email is not null and lower(trim(p_email)) ~ '^[a-z0-9][a-z0-9.+_-]*@(gmail|googlemail)\.com$';
$$;

-- googlemail.com is the same mailbox as gmail.com — store one form.
create or replace function public.normalize_gmail(p_email text)
returns text
language sql
immutable
as $$
  select regexp_replace(lower(trim(p_email)), '@googlemail\.com$', '@gmail.com');
$$;

-- ── 3. Tables ───────────────────────────────────────────────────────────
create table if not exists public.squad_manual_members (
  id uuid primary key default gen_random_uuid(),
  squad_id uuid not null references public.squads(id) on delete cascade,
  manual_name text not null check (length(trim(manual_name)) > 0),
  created_by uuid references public.profiles(id) on delete set null,
  claimed_user_id uuid references public.profiles(id) on delete set null,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists squad_manual_members_squad_idx on public.squad_manual_members (squad_id) where deleted_at is null;

alter table public.squad_manual_members enable row level security;
drop policy if exists squad_manual_members_select_all on public.squad_manual_members;
create policy squad_manual_members_select_all on public.squad_manual_members for select using (true);
-- Writes only through the SECURITY DEFINER functions below.

create table if not exists public.manual_player_identities (
  id uuid primary key default gen_random_uuid(),
  email text not null check (public.is_valid_gmail(email)),
  display_name text not null check (length(trim(display_name)) > 0),
  member_kind text not null check (member_kind in ('team_member', 'game_player', 'squad_manual', 'match_player')),
  member_id uuid,
  added_by uuid references public.profiles(id) on delete set null,
  claimed_user_id uuid references public.profiles(id) on delete set null,
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists manual_player_identities_email_idx on public.manual_player_identities (email) where claimed_user_id is null;
create index if not exists manual_player_identities_member_idx on public.manual_player_identities (member_kind, member_id);

alter table public.manual_player_identities enable row level security;
drop policy if exists manual_player_identities_select_own on public.manual_player_identities;
create policy manual_player_identities_select_own on public.manual_player_identities
  for select using (added_by = auth.uid());
-- No insert/update/delete policies: writes only through the functions below.

-- ── 4. Helpers ──────────────────────────────────────────────────────────
create or replace function public.can_manage_squad(p_squad_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select auth.uid() is not null and (
    exists (select 1 from public.squads s where s.id = p_squad_id and s.squad_owner_id = auth.uid() and s.deleted_at is null)
    or exists (
      select 1 from public.squad_members m
       where m.squad_id = p_squad_id and m.user_id = auth.uid() and m.role = 'host' and m.status = 'ACTIVE'
    )
  );
$$;

-- Records/replaces the Gmail for one manual member (internal).
create or replace function public.upsert_manual_identity(p_kind text, p_member_id uuid, p_name text, p_email text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_email text := public.normalize_gmail(p_email);
begin
  if not public.is_valid_gmail(v_email) then
    raise exception 'Please enter a valid Gmail address (e.g. name@gmail.com).';
  end if;
  if p_member_id is not null then
    delete from public.manual_player_identities
     where member_kind = p_kind and member_id = p_member_id and claimed_user_id is null;
  end if;
  insert into public.manual_player_identities (email, display_name, member_kind, member_id, added_by)
  values (v_email, trim(p_name), p_kind, p_member_id, auth.uid());
end;
$$;
revoke all on function public.upsert_manual_identity(text, uuid, text, text) from public, anon, authenticated;

-- ── 5. Add-manually RPCs (now with an optional Gmail) ──────────────────
drop function if exists public.add_manual_team_member(uuid, text);
create or replace function public.add_manual_team_member(p_team_id uuid, p_name text, p_email text default null)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_game_id uuid;
  v_member_id uuid;
  v_trimmed text := trim(p_name);
begin
  if v_trimmed = '' then raise exception 'A name is required.'; end if;
  if p_email is not null and trim(p_email) <> '' and not public.is_valid_gmail(p_email) then
    raise exception 'Please enter a valid Gmail address (e.g. name@gmail.com).';
  end if;
  select game_id into v_game_id from public.tournament_teams where id = p_team_id and deleted_at is null;
  if v_game_id is null then raise exception 'Team not found.'; end if;
  if not public.is_game_host(v_game_id) then raise exception 'Only a game host can add a player manually.'; end if;
  insert into public.tournament_team_members (team_id, manual_name, status, joined_at)
  values (p_team_id, v_trimmed, 'JOINED', now()) returning id into v_member_id;
  if p_email is not null and trim(p_email) <> '' then
    perform public.upsert_manual_identity('team_member', v_member_id, v_trimmed, p_email);
  end if;
  return v_member_id;
end;
$$;
grant execute on function public.add_manual_team_member(uuid, text, text) to authenticated;

drop function if exists public.add_manual_game_player(uuid, text);
create or replace function public.add_manual_game_player(p_game_id uuid, p_name text, p_email text default null)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_player_id uuid;
  v_trimmed text := trim(p_name);
begin
  if v_trimmed = '' then raise exception 'A name is required.'; end if;
  if p_email is not null and trim(p_email) <> '' and not public.is_valid_gmail(p_email) then
    raise exception 'Please enter a valid Gmail address (e.g. name@gmail.com).';
  end if;
  if not public.is_game_host(p_game_id) then raise exception 'Only a game host can add a player manually.'; end if;
  insert into public.game_players (game_id, manual_name, status, joined_at, payment_status)
  values (p_game_id, v_trimmed, 'JOINED', now(), 'PENDING') returning id into v_player_id;
  if p_email is not null and trim(p_email) <> '' then
    perform public.upsert_manual_identity('game_player', v_player_id, v_trimmed, p_email);
  end if;
  return v_player_id;
end;
$$;
grant execute on function public.add_manual_game_player(uuid, text, text) to authenticated;

create or replace function public.add_manual_squad_member(p_squad_id uuid, p_name text, p_email text default null)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_id uuid;
  v_trimmed text := trim(p_name);
  v_max integer;
  v_count integer;
begin
  if v_trimmed = '' then raise exception 'A name is required.'; end if;
  if p_email is not null and trim(p_email) <> '' and not public.is_valid_gmail(p_email) then
    raise exception 'Please enter a valid Gmail address (e.g. name@gmail.com).';
  end if;
  if not public.can_manage_squad(p_squad_id) then
    raise exception 'Only the team captain or a host can add a player manually.';
  end if;
  select max_players into v_max from public.squads where id = p_squad_id and deleted_at is null;
  if v_max is not null then
    select
      (select count(*) from public.squad_members where squad_id = p_squad_id and status = 'ACTIVE')
      + (select count(*) from public.squad_manual_members where squad_id = p_squad_id and deleted_at is null)
      into v_count;
    if v_count >= v_max then raise exception 'This team is full.'; end if;
  end if;
  insert into public.squad_manual_members (squad_id, manual_name, created_by)
  values (p_squad_id, v_trimmed, auth.uid()) returning id into v_id;
  if p_email is not null and trim(p_email) <> '' then
    perform public.upsert_manual_identity('squad_manual', v_id, v_trimmed, p_email);
  end if;
  return v_id;
end;
$$;
grant execute on function public.add_manual_squad_member(uuid, text, text) to authenticated;

create or replace function public.remove_manual_squad_member(p_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_squad uuid;
begin
  select squad_id into v_squad from public.squad_manual_members where id = p_id and deleted_at is null;
  if v_squad is null then raise exception 'Player not found.'; end if;
  if not public.can_manage_squad(v_squad) then
    raise exception 'Only the team captain or a host can remove this player.';
  end if;
  update public.squad_manual_members set deleted_at = now() where id = p_id;
  delete from public.manual_player_identities
   where member_kind = 'squad_manual' and member_id = p_id and claimed_user_id is null;
end;
$$;
grant execute on function public.remove_manual_squad_member(uuid) to authenticated;

-- Host attaches (or changes) the Gmail of a player who was added by name
-- only. p_kind: 'team_member' | 'game_player' | 'squad_manual'.
create or replace function public.set_manual_player_email(p_kind text, p_member_id uuid, p_email text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_name text;
  v_allowed boolean := false;
begin
  if p_kind = 'team_member' then
    select m.manual_name, public.is_game_host(t.game_id) into v_name, v_allowed
      from public.tournament_team_members m join public.tournament_teams t on t.id = m.team_id
     where m.id = p_member_id and m.user_id is null and m.deleted_at is null;
  elsif p_kind = 'game_player' then
    select p.manual_name, public.is_game_host(p.game_id) into v_name, v_allowed
      from public.game_players p
     where p.id = p_member_id and p.user_id is null and p.deleted_at is null;
  elsif p_kind = 'squad_manual' then
    select s.manual_name, public.can_manage_squad(s.squad_id) into v_name, v_allowed
      from public.squad_manual_members s
     where s.id = p_member_id and s.deleted_at is null;
  else
    raise exception 'Unknown player type.';
  end if;
  if v_name is null then raise exception 'Player not found.'; end if;
  if not coalesce(v_allowed, false) then raise exception 'Only a host can do this.'; end if;
  perform public.upsert_manual_identity(p_kind, p_member_id, v_name, p_email);
end;
$$;
grant execute on function public.set_manual_player_email(text, uuid, text) to authenticated;

-- Create New Match: a player typed in with a Gmail (no member row).
create or replace function public.record_manual_player_identity(p_name text, p_email text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if auth.uid() is null then raise exception 'Not signed in.'; end if;
  if trim(coalesce(p_name, '')) = '' then raise exception 'A name is required.'; end if;
  perform public.upsert_manual_identity('match_player', null, p_name, p_email);
end;
$$;
grant execute on function public.record_manual_player_identity(text, text) to authenticated;

-- ── 6. Roster lock: let a claim through ────────────────────────────────
-- Same as before, plus: a claim (manual row → real user, status unchanged)
-- from claim_manual_player_identities() isn't blocked by a submitted team's
-- roster lock — it isn't a roster change, the same player just gets their
-- account attached. The flag can only be set inside that function.
create or replace function public.enforce_team_roster_rules()
returns trigger
language plpgsql
as $function$
declare
  v_team_status public.tournament_team_status_type;
  v_players_per_team integer;
  v_joined_count integer;
  v_venue_id uuid;
  v_booking_id uuid;
  v_custom_venue_name text;
  v_venue_booked boolean;
begin
  if tg_op = 'UPDATE'
     and coalesce(current_setting('hitlit.claiming_identity', true), '') = 'on'
     and new.status = old.status
     and new.team_id = old.team_id then
    return new;
  end if;

  select t.status, g.players_per_team, g.venue_id, g.booking_id, g.custom_venue_name
    into v_team_status, v_players_per_team, v_venue_id, v_booking_id, v_custom_venue_name
    from public.tournament_teams t
    join public.games g on g.id = t.game_id
    where t.id = new.team_id;

  v_venue_booked := case when v_venue_id is not null then v_booking_id is not null else v_custom_venue_name is not null end;

  if v_team_status in ('PENDING_HOST_APPROVAL', 'APPROVED') then
    if tg_op = 'UPDATE' and old.status = 'JOINED' and new.status in ('LEFT', 'REMOVED') and not v_venue_booked then
      update public.tournament_teams
      set status = 'FORMING'
      where id = new.team_id and status in ('PENDING_HOST_APPROVAL', 'APPROVED');
    else
      raise exception 'This team''s roster is locked while it is submitted to the tournament host.';
    end if;
  end if;

  if new.status = 'PENDING' and tg_op = 'INSERT' and v_team_status not in ('FORMING', 'REJECTED') then
    raise exception 'This team is not currently accepting join requests.';
  end if;

  if new.status = 'JOINED' then
    select count(*) into v_joined_count
      from public.tournament_team_members
      where team_id = new.team_id and status = 'JOINED' and deleted_at is null
        and id is distinct from new.id;

    if v_players_per_team is not null and v_joined_count >= v_players_per_team then
      raise exception 'Team already has the required number of players (%).', v_players_per_team;
    end if;
  end if;

  return new;
end;
$function$;

-- ── 7. Claim on sign-in ─────────────────────────────────────────────────
create or replace function public.claim_manual_player_identities()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_rec record;
  v_squad uuid;
  v_linked integer := 0;
  v_name text;
begin
  if v_uid is null then return 0; end if;
  -- Only a verified email counts (Google sign-in is always verified).
  select public.normalize_gmail(email) into v_email
    from auth.users where id = v_uid and email_confirmed_at is not null;
  if v_email is null or not public.is_valid_gmail(v_email) then return 0; end if;

  perform set_config('hitlit.claiming_identity', 'on', true);

  for v_rec in
    select * from public.manual_player_identities
     where email = v_email and claimed_user_id is null
     order by created_at
  loop
    begin
      if v_rec.member_kind = 'team_member' then
        update public.tournament_team_members
           set user_id = v_uid, manual_name = null
         where id = v_rec.member_id and user_id is null and deleted_at is null;
      elsif v_rec.member_kind = 'game_player' then
        update public.game_players
           set user_id = v_uid, manual_name = null
         where id = v_rec.member_id and user_id is null and deleted_at is null;
      elsif v_rec.member_kind = 'squad_manual' then
        select squad_id into v_squad from public.squad_manual_members
         where id = v_rec.member_id and deleted_at is null;
        if v_squad is not null then
          if not exists (
            select 1 from public.squad_members
             where squad_id = v_squad and user_id = v_uid and status = 'ACTIVE'
          ) then
            insert into public.squad_members (squad_id, user_id, status, role, joined_at)
            values (v_squad, v_uid, 'ACTIVE', 'member', now());
          end if;
          update public.squad_manual_members
             set deleted_at = now(), claimed_user_id = v_uid, claimed_at = now()
           where id = v_rec.member_id;
        end if;
      end if;
      update public.manual_player_identities
         set claimed_user_id = v_uid, claimed_at = now()
       where id = v_rec.id;
      v_linked := v_linked + 1;
      v_name := v_rec.display_name;
    exception when others then
      -- e.g. already on that team/game under their own account — leave it
      -- unclaimed and carry on with the rest.
      null;
    end;
  end loop;

  perform set_config('hitlit.claiming_identity', '', true);

  -- Profile name = the name the host typed — only for a profile that
  -- hasn't finished onboarding (a brand-new sign-up), never overwriting an
  -- existing user's own name. They can change it later in Account Settings.
  if v_name is not null then
    update public.profiles set full_name = v_name where id = v_uid and gender is null;
  end if;

  return v_linked;
end;
$$;
grant execute on function public.claim_manual_player_identities() to authenticated;
