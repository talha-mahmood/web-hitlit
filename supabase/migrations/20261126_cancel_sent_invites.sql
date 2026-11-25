-- Lets whoever sent an invite take it back before it's answered.
--
-- * cancel_user_invite        — a player invite into a game / squad (team,
--                               club, group…) / event / tournament team.
-- * cancel_game_squad_invite  — a whole team invited into a game or
--                               tournament team slot. Also clears an old
--                               DECLINED invite, so the host can invite
--                               that team again (each team can only hold one
--                               invite row per game).
-- * my_pending_sent_invite_user_ids — who still has a pending invite for a
--                               game / squad / event / team, so the invite
--                               sheet can show "Invited · Cancel" for them.
--
-- Allowed for the person who sent the invite, or the game / tournament
-- host (creator or co-host), squad owner/host, or event owner. The pending
-- invite row is deleted (freeing it to be sent again later) and the
-- recipients' "you're invited" notification is removed with it, so nobody is
-- left with Approve / Decline buttons for an invite that no longer exists.

create or replace function public.can_manage_invite_target(p_kind text, p_target_id uuid, p_uid uuid)
returns boolean
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_game_id uuid;
begin
  if p_uid is null then
    return false;
  end if;
  if p_kind = 'game' then
    return exists (
      select 1 from public.games g
       where g.id = p_target_id
         and (g.creator_id = p_uid or p_uid = any(coalesce(g.co_host_ids, '{}'::uuid[])))
    );
  elsif p_kind = 'squad' then
    return exists (select 1 from public.squads s where s.id = p_target_id and s.squad_owner_id = p_uid)
        or exists (
          select 1 from public.squad_members sm
           where sm.squad_id = p_target_id and sm.user_id = p_uid
             and sm.role = 'host' and sm.status = 'ACTIVE'
        );
  elsif p_kind = 'event' then
    return exists (select 1 from public.events e where e.id = p_target_id and e.event_owner_id = p_uid);
  elsif p_kind = 'team' then
    select game_id into v_game_id from public.tournament_teams where id = p_target_id;
    return v_game_id is not null and public.can_manage_invite_target('game', v_game_id, p_uid);
  end if;
  return false;
end;
$$;

revoke all on function public.can_manage_invite_target(text, uuid, uuid) from public, anon, authenticated;

create or replace function public.cancel_user_invite(p_kind text, p_target_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
  v_by uuid;
  v_type text;
  v_target_key text;
  v_target_snake text;
begin
  if v_uid is null then
    raise exception 'You must be signed in.';
  end if;

  if p_kind = 'game' then
    select id, invited_by into v_id, v_by from public.game_invites
     where game_id = p_target_id and invited_user_id = p_user_id and status = 'pending'
     order by created_at desc limit 1;
    v_type := 'game_invite';
    v_target_key := 'gameId';
    v_target_snake := 'game_id';
  elsif p_kind = 'squad' then
    select id, invited_by into v_id, v_by from public.squad_invites
     where squad_id = p_target_id and invited_user_id = p_user_id and status = 'pending'
     order by created_at desc limit 1;
    v_type := 'squad_invite';
    v_target_key := 'squadId';
    v_target_snake := 'squad_id';
  elsif p_kind = 'event' then
    select id, invited_by into v_id, v_by from public.event_invites
     where event_id = p_target_id and invited_user_id = p_user_id and status = 'pending'
     order by created_at desc limit 1;
    v_type := 'event_invite';
    v_target_key := 'eventId';
    v_target_snake := 'event_id';
  elsif p_kind = 'team' then
    select id, invited_by into v_id, v_by from public.tournament_team_invites
     where team_id = p_target_id and invited_user_id = p_user_id and status = 'pending'
     order by created_at desc limit 1;
    v_type := 'team_invite';
    v_target_key := 'teamId';
    v_target_snake := 'team_id';
  else
    raise exception 'Unknown invite type.';
  end if;

  if v_id is null then
    raise exception 'This invite has already been answered or cancelled.';
  end if;
  if v_by <> v_uid and not public.can_manage_invite_target(p_kind, p_target_id, v_uid) then
    raise exception 'Only the person who sent this invite can cancel it.';
  end if;

  if p_kind = 'game' then
    delete from public.game_invites where id = v_id;
  elsif p_kind = 'squad' then
    delete from public.squad_invites where id = v_id;
  elsif p_kind = 'event' then
    delete from public.event_invites where id = v_id;
  else
    delete from public.tournament_team_invites where id = v_id;
  end if;

  update public.notifications
     set deleted_at = now()
   where user_id = p_user_id
     and type = v_type
     and deleted_at is null
     and (
       data ->> 'inviteId' = v_id::text
       or data ->> 'invite_id' = v_id::text
       or (
         coalesce(data ->> 'inviteId', data ->> 'invite_id') is null
         and (data ->> v_target_key = p_target_id::text or data ->> v_target_snake = p_target_id::text)
       )
     );
end;
$$;

revoke all on function public.cancel_user_invite(text, uuid, uuid) from public, anon;
grant execute on function public.cancel_user_invite(text, uuid, uuid) to authenticated;

create or replace function public.my_pending_sent_invite_user_ids(p_kind text, p_target_id uuid)
returns uuid[]
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_manager boolean;
  v_ids uuid[];
begin
  if v_uid is null then
    return '{}'::uuid[];
  end if;
  v_manager := public.can_manage_invite_target(p_kind, p_target_id, v_uid);

  if p_kind = 'game' then
    select coalesce(array_agg(invited_user_id), '{}') into v_ids from public.game_invites
     where game_id = p_target_id and status = 'pending' and (v_manager or invited_by = v_uid);
  elsif p_kind = 'squad' then
    select coalesce(array_agg(invited_user_id), '{}') into v_ids from public.squad_invites
     where squad_id = p_target_id and status = 'pending' and (v_manager or invited_by = v_uid);
  elsif p_kind = 'event' then
    select coalesce(array_agg(invited_user_id), '{}') into v_ids from public.event_invites
     where event_id = p_target_id and status = 'pending' and (v_manager or invited_by = v_uid);
  elsif p_kind = 'team' then
    select coalesce(array_agg(invited_user_id), '{}') into v_ids from public.tournament_team_invites
     where team_id = p_target_id and status = 'pending' and (v_manager or invited_by = v_uid);
  else
    v_ids := '{}'::uuid[];
  end if;
  return v_ids;
end;
$$;

revoke all on function public.my_pending_sent_invite_user_ids(text, uuid) from public, anon;
grant execute on function public.my_pending_sent_invite_user_ids(text, uuid) to authenticated;

create or replace function public.cancel_game_squad_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.game_squad_invites%rowtype;
begin
  if v_uid is null then
    raise exception 'You must be signed in.';
  end if;
  select * into v_invite from public.game_squad_invites where id = p_invite_id;
  if not found then
    raise exception 'This invite has already been cancelled.';
  end if;
  if v_invite.status = 'accepted' then
    raise exception 'This team has already accepted the invite.';
  end if;
  if v_invite.invited_by <> v_uid and not public.can_manage_invite_target('game', v_invite.game_id, v_uid) then
    raise exception 'Only the host who sent this invite can cancel it.';
  end if;

  delete from public.game_squad_invites where id = p_invite_id;

  update public.notifications
     set deleted_at = now()
   where type = 'squad_team_invite'
     and deleted_at is null
     and data ->> 'inviteId' = p_invite_id::text;
end;
$$;

revoke all on function public.cancel_game_squad_invite(uuid) from public, anon;
grant execute on function public.cancel_game_squad_invite(uuid) to authenticated;
