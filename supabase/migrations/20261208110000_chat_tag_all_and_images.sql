-- ============================================================================
-- Chats (game / tournament, team, club / training camp / team group, event):
--
--  1. @tagging everywhere + "@all": team, squad and event messages get the
--     same `mentions` jsonb column game messages already have. A mention of
--     entityType 'player' notifies that player; 'all' notifies every member
--     of that chat; 'team' (game chats only) notifies that team's players.
--
--  2. Photos in chat (WhatsApp-style, with an optional caption): every chat
--     message can carry one compressed image (image_url + image_path in the
--     chat-images bucket, image_expires_at = sent time + 24 hours). Photos
--     are removed from storage 24 hours after upload by the
--     cleanup-chat-images Edge Function (supabase/functions/), run every
--     hour by pg_cron — so the free storage plan never fills up. The
--     message stays; the app shows "Photo expired" once it's gone.
--
-- Run in the Supabase SQL Editor, then deploy the Edge Function:
--   supabase functions deploy cleanup-chat-images --no-verify-jwt
-- Safe to re-run.
-- ============================================================================

-- ── Columns ─────────────────────────────────────────────────────────────────
alter table public.team_messages add column if not exists mentions jsonb;
alter table public.squad_messages add column if not exists mentions jsonb;
alter table public.event_messages add column if not exists mentions jsonb;

do $$
declare t text;
begin
  foreach t in array array['game_messages','team_messages','squad_messages','event_messages'] loop
    execute format('alter table public.%I add column if not exists image_url text', t);
    execute format('alter table public.%I add column if not exists image_path text', t);
    execute format('alter table public.%I add column if not exists image_expires_at timestamptz', t);
  end loop;
end $$;

-- ── Storage bucket (each user uploads into their own <user_id>/ folder) ─────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-images', 'chat-images', true, 2097152, array['image/webp','image/jpeg','image/png'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists chat_images_public_read on storage.objects;
create policy chat_images_public_read on storage.objects
  for select to public using (bucket_id = 'chat-images');

drop policy if exists chat_images_insert_own_folder on storage.objects;
create policy chat_images_insert_own_folder on storage.objects
  for insert to authenticated with check (
    bucket_id = 'chat-images' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists chat_images_delete_own_folder on storage.objects;
create policy chat_images_delete_own_folder on storage.objects
  for delete to authenticated using (
    bucket_id = 'chat-images' and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ── Everyone in a chat (for @all) ───────────────────────────────────────────
create or replace function public.chat_member_ids(p_table text, p_id uuid)
 returns uuid[]
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select coalesce(array_agg(distinct u), '{}'::uuid[]) from (
    select gp.user_id as u from public.game_players gp
      where p_table = 'game_messages' and gp.game_id = p_id and gp.status = 'JOINED'
    union
    select ttm.user_id from public.tournament_teams tt
      join public.tournament_team_members ttm on ttm.team_id = tt.id
      where p_table = 'game_messages' and tt.game_id = p_id and ttm.status = 'JOINED'
    union
    select g.creator_id from public.games g where p_table = 'game_messages' and g.id = p_id
    union
    select unnest(coalesce(g.co_host_ids, '{}'::uuid[])) from public.games g where p_table = 'game_messages' and g.id = p_id
    union
    select ttm.user_id from public.tournament_team_members ttm
      where p_table = 'team_messages' and ttm.team_id = p_id and ttm.status = 'JOINED'
    union
    select s.squad_owner_id from public.squads s where p_table = 'squad_messages' and s.id = p_id
    union
    select sm.user_id from public.squad_members sm
      where p_table = 'squad_messages' and sm.squad_id = p_id and sm.status = 'ACTIVE'
    union
    select e.event_owner_id from public.events e where p_table = 'event_messages' and e.id = p_id
    union
    select em.user_id from public.event_members em
      where p_table = 'event_messages' and em.event_id = p_id and em.status = 'ACTIVE'
  ) r where u is not null;
$function$;

revoke all on function public.chat_member_ids(text, uuid) from public, anon, authenticated;

-- ── Mention notifications: team / squad / event chats ───────────────────────
create or replace function public.notify_chat_message_mentions()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_scope_id uuid;
  v_chat text;
  v_sender text;
  v_data jsonb;
  v_item jsonb;
  v_type text;
  v_id text;
  v_all uuid[];
  v_notified uuid[] := '{}';
  v_uid uuid;
begin
  if new.deleted_at is not null or new.mentions is null or jsonb_typeof(new.mentions) <> 'array' or jsonb_array_length(new.mentions) = 0 then
    return new;
  end if;

  if tg_table_name = 'team_messages' then
    v_scope_id := new.team_id;
    select tt.name, jsonb_build_object('eventCategory', 'chat_message', 'gameId', tt.game_id, 'teamId', tt.id, 'messageId', new.id)
      into v_chat, v_data from public.tournament_teams tt where tt.id = new.team_id;
  elsif tg_table_name = 'squad_messages' then
    v_scope_id := new.squad_id;
    select s.name into v_chat from public.squads s where s.id = new.squad_id;
    v_data := jsonb_build_object('eventCategory', 'chat_message', 'squadId', new.squad_id, 'messageId', new.id);
  elsif tg_table_name = 'event_messages' then
    v_scope_id := new.event_id;
    select e.name into v_chat from public.events e where e.id = new.event_id;
    v_data := jsonb_build_object('eventCategory', 'chat_message', 'eventId', new.event_id, 'messageId', new.id);
  else
    return new;
  end if;

  select full_name into v_sender from public.profiles where id = new.sender_id;
  v_all := public.chat_member_ids(tg_table_name, v_scope_id);

  for v_item in select * from jsonb_array_elements(new.mentions) loop
    v_type := v_item ->> 'entityType';
    v_id := v_item ->> 'entityId';
    if v_type = 'all' then
      foreach v_uid in array v_all loop
        if v_uid <> new.sender_id and not (v_uid = any(v_notified)) then
          v_notified := v_notified || v_uid;
          perform public.create_notification(
            v_uid,
            'Everyone was tagged',
            coalesce(v_sender, 'Someone') || ' tagged everyone in the "' || coalesce(v_chat, 'group') || '" chat',
            'chat_mention',
            v_data
          );
        end if;
      end loop;
    elsif v_type = 'player' and v_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      v_uid := v_id::uuid;
      -- Only people who are actually in this chat.
      if v_uid <> new.sender_id and v_uid = any(v_all) and not (v_uid = any(v_notified)) then
        v_notified := v_notified || v_uid;
        perform public.create_notification(
          v_uid,
          'You were tagged',
          coalesce(v_sender, 'Someone') || ' tagged you in the "' || coalesce(v_chat, 'group') || '" chat',
          'chat_mention',
          v_data
        );
      end if;
    end if;
  end loop;
  return new;
end;
$function$;

drop trigger if exists notify_team_message_mentions on public.team_messages;
create trigger notify_team_message_mentions after insert on public.team_messages
  for each row execute function public.notify_chat_message_mentions();
drop trigger if exists notify_squad_message_mentions on public.squad_messages;
create trigger notify_squad_message_mentions after insert on public.squad_messages
  for each row execute function public.notify_chat_message_mentions();
drop trigger if exists notify_event_message_mentions on public.event_messages;
create trigger notify_event_message_mentions after insert on public.event_messages
  for each row execute function public.notify_chat_message_mentions();

-- ── Game / tournament chat: same as before, plus @all ───────────────────────
create or replace function public.notify_game_message_mentions()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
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

    if v_type = 'all' then
      foreach v_uid in array public.chat_member_ids('game_messages', new.game_id) loop
        if v_uid <> new.sender_id and not (v_uid = any(v_notified)) then
          v_notified := v_notified || v_uid;
          perform public.create_notification(
            v_uid,
            'Everyone was tagged',
            coalesce(v_sender, 'Someone') || ' tagged everyone in the "' || coalesce(v_title, 'game') || '" chat',
            'game_mention',
            jsonb_build_object('gameId', new.game_id)
          );
        end if;
      end loop;
      continue;
    end if;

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
$function$;

-- ── New-message notifications: a photo with no caption still notifies ──────
create or replace function public.notify_chat_message_members()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_users uuid[];
  v_user_id uuid;
  v_data jsonb;
  v_title text;
  v_body text;
  v_sender_id uuid;
  v_root_id uuid;
begin
  if tg_table_name = 'community_comments' then
    if coalesce(trim(new.body), '') = '' then return new; end if;
    v_sender_id := new.user_id;
    v_body := left(new.body, 180);
  else
    if new.deleted_at is not null then return new; end if;
    if coalesce(trim(new.message), '') = '' then
      if to_jsonb(new) ->> 'image_url' is null then return new; end if;
      v_body := '📷 Photo';
    else
      v_body := left(new.message, 180);
    end if;
    v_sender_id := new.sender_id;
  end if;

  if tg_table_name = 'game_messages' then
    select coalesce(array_agg(distinct r.user_id), '{}'::uuid[])
      into v_users
      from (
        select gp.user_id
          from public.game_players gp
         where gp.game_id = new.game_id and gp.status = 'JOINED'
        union
        select ttm.user_id
          from public.tournament_teams tt
          join public.tournament_team_members ttm on ttm.team_id = tt.id
         where tt.game_id = new.game_id and ttm.status = 'JOINED'
        union
        select g.creator_id from public.games g where g.id = new.game_id
      ) r
     where r.user_id is not null and r.user_id <> v_sender_id;

    v_data := jsonb_build_object('eventCategory', 'chat_message', 'gameId', new.game_id, 'messageId', new.id);
    v_title := 'New message in game chat';

  elsif tg_table_name = 'team_messages' then
    select coalesce(array_agg(distinct ttm.user_id), '{}'::uuid[])
      into v_users
      from public.tournament_team_members ttm
     where ttm.team_id = new.team_id
       and ttm.status = 'JOINED'
       and ttm.user_id is not null
       and ttm.user_id <> v_sender_id;

    select jsonb_build_object(
      'eventCategory', 'chat_message',
      'gameId', tt.game_id,
      'teamId', new.team_id,
      'messageId', new.id
    )
      into v_data
      from public.tournament_teams tt
     where tt.id = new.team_id;

    v_title := 'New message in team chat';

  elsif tg_table_name = 'squad_messages' then
    select coalesce(array_agg(distinct r.user_id), '{}'::uuid[])
      into v_users
      from (
        select s.squad_owner_id as user_id
          from public.squads s
         where s.id = new.squad_id
        union
        select sm.user_id
          from public.squad_members sm
         where sm.squad_id = new.squad_id and sm.status = 'ACTIVE'
      ) r
     where r.user_id is not null and r.user_id <> v_sender_id;

    v_data := jsonb_build_object('eventCategory', 'chat_message', 'squadId', new.squad_id, 'messageId', new.id);
    v_title := 'New message in group chat';

  elsif tg_table_name = 'event_messages' then
    select coalesce(array_agg(distinct r.user_id), '{}'::uuid[])
      into v_users
      from (
        select em.user_id
          from public.event_members em
         where em.event_id = new.event_id and em.status = 'ACTIVE'
        union
        select e.event_owner_id
          from public.events e
         where e.id = new.event_id
      ) r
     where r.user_id is not null and r.user_id <> v_sender_id;

    v_data := jsonb_build_object('eventCategory', 'chat_message', 'eventId', new.event_id, 'messageId', new.id);
    v_title := 'New message in event chat';

  elsif tg_table_name = 'community_comments' then
    v_root_id := coalesce(new.root_id, new.id);

    select coalesce(array_agg(distinct r.user_id), '{}'::uuid[])
      into v_users
      from (
        select cc.user_id
          from public.community_comments cc
         where (cc.id = v_root_id or cc.root_id = v_root_id)
        union
        select (m.value->>'entityId')::uuid
          from jsonb_array_elements(coalesce(new.mentions, '[]'::jsonb)) m(value)
         where m.value->>'entityType' = 'player'
           and coalesce(m.value->>'entityId', '') ~*
             '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      ) r
     where r.user_id is not null and r.user_id <> v_sender_id;

    v_data := jsonb_build_object(
      'eventCategory', 'chat_message',
      'commentId', v_root_id,
      'highlightId', new.id,
      'messageId', new.id
    );
    v_title := 'New community message';
  else
    return new;
  end if;

  foreach v_user_id in array coalesce(v_users, '{}'::uuid[]) loop
    perform public.create_notification(v_user_id, v_title, v_body, 'chat_message', v_data);
  end loop;

  return new;
end;
$function$;

-- ── 24-hour photo cleanup ───────────────────────────────────────────────────
-- Storage paths of chat photos uploaded more than 24 hours ago (sent or not)
-- — read by the cleanup-chat-images Edge Function, which deletes them via the
-- Storage API (direct deletes from storage.objects are blocked).
create or replace function public.expired_chat_image_paths(p_limit integer default 500)
 returns setof text
 language sql
 stable
 security definer
 set search_path to 'public', 'storage'
as $function$
  select o.name from storage.objects o
   where o.bucket_id = 'chat-images' and o.created_at < now() - interval '24 hours'
   order by o.created_at
   limit greatest(1, least(p_limit, 1000));
$function$;

revoke all on function public.expired_chat_image_paths(integer) from public, anon, authenticated;
grant execute on function public.expired_chat_image_paths(integer) to service_role;

-- Clears the deleted photos' paths from their messages (the app then shows
-- "Photo expired").
create or replace function public.mark_chat_images_deleted(p_paths text[])
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  update public.game_messages set image_path = null where image_path = any(p_paths);
  update public.team_messages set image_path = null where image_path = any(p_paths);
  update public.squad_messages set image_path = null where image_path = any(p_paths);
  update public.event_messages set image_path = null where image_path = any(p_paths);
end;
$function$;

revoke all on function public.mark_chat_images_deleted(text[]) from public, anon, authenticated;
grant execute on function public.mark_chat_images_deleted(text[]) to service_role;

-- Every hour, call the Edge Function.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'cleanup-chat-images') then
    perform cron.unschedule('cleanup-chat-images');
  end if;
end $$;

select cron.schedule(
  'cleanup-chat-images',
  '17 * * * *',
  $cron$
    select net.http_post(
      url := 'https://gexddahyiaphsjevsnng.supabase.co/functions/v1/cleanup-chat-images',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := '{}'::jsonb
    );
  $cron$
);

notify pgrst, 'reload schema';
