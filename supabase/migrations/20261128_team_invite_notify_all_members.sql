-- "Invite Team" (a host invites an app team into one team slot of a game or
-- tournament): keep every member of the invited team informed.
--
--   Invite sent      → every member (unchanged: owner + all active members).
--   Invite accepted  → the inviting host (unchanged) AND every member of the
--                      team: the team has joined the game.
--   Invite declined  → the inviting host (unchanged) AND every member: the
--                      team's host turned it down.
--   Invite withdrawn → (host cancels it) every member is told, and the
--                      original "Team invite" notifications are removed.
--
-- The person who did the action isn't notified about their own action.
-- Run this whole file once in the Supabase SQL editor.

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
  v_actor uuid := auth.uid();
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
    -- The host who sent the invite (unchanged).
    perform public.create_notification(
      new.invited_by,
      case when new.status = 'accepted' then 'Team invite accepted' else 'Team invite declined' end,
      '"' || coalesce(v_squad_name, 'The team') || '" ' ||
        case when new.status = 'accepted' then 'accepted your invite and joined "' else 'declined your invite to "' end ||
        coalesce(v_game_title, 'your game') || '"',
      case when new.status = 'accepted' then 'squad_team_invite_accepted' else 'squad_team_invite_declined' end,
      jsonb_build_object('gameId', new.game_id)
    );

    -- Every member of the invited team.
    for v_uid in
      select v_owner where v_owner is not null
      union
      select sm.user_id from public.squad_members sm
       where sm.squad_id = new.squad_id and sm.status = 'ACTIVE' and sm.user_id is not null
    loop
      continue when v_uid = new.invited_by or v_uid = v_actor;
      perform public.create_notification(
        v_uid,
        case when new.status = 'accepted' then 'Your team joined' else 'Team invite declined' end,
        case when new.status = 'accepted'
          then 'Your team "' || coalesce(v_squad_name, '') || '" accepted the invite and is now playing in "' || coalesce(v_game_title, 'a game') || '"'
          else 'Your team "' || coalesce(v_squad_name, '') || '" declined the invite to "' || coalesce(v_game_title, 'a game') || '"'
        end,
        case when new.status = 'accepted' then 'squad_team_invite_accepted' else 'squad_team_invite_declined' end,
        jsonb_build_object('gameId', new.game_id, 'squadId', new.squad_id)
      );
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists notify_squad_team_invite_events on public.game_squad_invites;
create trigger notify_squad_team_invite_events
  after insert or update on public.game_squad_invites
  for each row execute function public.notify_squad_team_invite_events();

-- Host withdraws a team invite: same checks as before, plus every member of
-- the invited team is told it was withdrawn (only for a still-pending
-- team-slot invite).
create or replace function public.cancel_game_squad_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_invite public.game_squad_invites%rowtype;
  v_game_title text;
  v_squad_name text;
  v_owner uuid;
  v_member uuid;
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

  if v_invite.status = 'pending' and v_invite.team_id is not null then
    select title into v_game_title from public.games where id = v_invite.game_id;
    select name, squad_owner_id into v_squad_name, v_owner from public.squads where id = v_invite.squad_id;
    for v_member in
      select v_owner where v_owner is not null
      union
      select sm.user_id from public.squad_members sm
       where sm.squad_id = v_invite.squad_id and sm.status = 'ACTIVE' and sm.user_id is not null
    loop
      continue when v_member = v_uid;
      perform public.create_notification(
        v_member,
        'Team invite withdrawn',
        'The invite for your team "' || coalesce(v_squad_name, '') || '" to play in "' || coalesce(v_game_title, 'a game') || '" was withdrawn by the host',
        'squad_team_invite_declined',
        jsonb_build_object('gameId', v_invite.game_id, 'squadId', v_invite.squad_id)
      );
    end loop;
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

-- Live updates: the host's team slot card and the invited team's page update
-- the moment an invite is sent, accepted, declined or withdrawn. "replica
-- identity full" lets the app's game_id / squad_id filters match deletes too.
alter table public.game_squad_invites replica identity full;
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_squad_invites'
  ) then
    alter publication supabase_realtime add table public.game_squad_invites;
  end if;
end $$;

notify pgrst, 'reload schema';
