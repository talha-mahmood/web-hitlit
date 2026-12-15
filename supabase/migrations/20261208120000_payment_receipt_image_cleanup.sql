-- ============================================================================
-- Payment receipt images are removed from storage when no longer needed:
--
--  * Games / tournaments: 24 hours after the game is marked COMPLETED.
--  * Events: 24 hours after the event's end date/time.
--  * Training camps: on the monthly refresh day (refresh_monthly_payment_receipts
--    already deletes the receipt rows then — their files are now removed too),
--    so last month's receipt stays visible until the refresh day.
--  * Teams / clubs: never (they don't complete).
--  * Any file no receipt points at any more (re-uploaded after a rejection,
--    cancelled, cleared by the monthly refresh) — removed after 1 hour.
--
-- For games/events the receipt ROW is kept (so approved/rejected stars still
-- show) and only image_deleted_at is set; the app shows "Receipt removed".
--
-- Files are deleted by the cleanup-chat-images Edge Function (hourly pg_cron
-- job from 20261208110000_chat_tag_all_and_images.sql) through the Storage
-- API — Supabase blocks deleting storage.objects with SQL.
-- Run AFTER 20261208110000_chat_tag_all_and_images.sql. Safe to re-run.
-- ============================================================================

alter table public.payment_receipts
  add column if not exists image_deleted_at timestamptz;

-- A new image uploaded on the same receipt row is a fresh, existing file.
create or replace function public.payment_receipts_reset_image_deleted()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  if new.image_url is distinct from old.image_url then
    new.image_deleted_at := null;
  end if;
  return new;
end;
$function$;

drop trigger if exists payment_receipts_reset_image_deleted on public.payment_receipts;
create trigger payment_receipts_reset_image_deleted
  before update of image_url on public.payment_receipts
  for each row execute function public.payment_receipts_reset_image_deleted();

-- ── When did a game become COMPLETED?───────────────────────────────────────
alter table public.games
  add column if not exists completed_at timestamptz;

create or replace function public.games_set_completed_at()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  if new.status = 'COMPLETED' and (tg_op = 'INSERT' or old.status is distinct from 'COMPLETED') then
    new.completed_at := coalesce(new.completed_at, now());
  elsif new.status is distinct from 'COMPLETED' then
    new.completed_at := null;
  end if;
  return new;
end;
$function$;

drop trigger if exists games_set_completed_at on public.games;
create trigger games_set_completed_at
  before insert or update of status on public.games
  for each row execute function public.games_set_completed_at();

-- Games completed before this migration: last update is the best guess.
update public.games
   set completed_at = updated_at
 where status = 'COMPLETED' and completed_at is null;

-- ── Storage path of a receipt image URL ─────────────────────────────────────
create or replace function public.payment_receipt_image_path(p_url text)
 returns text
 language sql
 immutable
as $function$
  select nullif(split_part(split_part(p_url, '/payment-receipts/', 2), '?', 1), '');
$function$;

-- ── Files the cleanup Edge Function should remove ───────────────────────────
create or replace function public.expired_payment_receipt_paths(p_limit integer default 500)
 returns setof text
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  (
    -- Receipts of games/tournaments completed 24+ hours ago.
    select public.payment_receipt_image_path(r.image_url)
      from public.payment_receipts r
      join public.games g on g.id = r.entity_id
     where r.entity_type = 'game'
       and r.image_deleted_at is null
       and g.status = 'COMPLETED'
       and g.completed_at < now() - interval '24 hours'
       and public.payment_receipt_image_path(r.image_url) is not null
    union
    -- Receipts of events that ended 24+ hours ago.
    select public.payment_receipt_image_path(r.image_url)
      from public.payment_receipts r
      join public.events e on e.id = r.entity_id
     where r.entity_type = 'event'
       and r.image_deleted_at is null
       and ((coalesce(e.end_date, e.event_date) + e.end_time) at time zone 'Asia/Karachi') < now() - interval '24 hours'
       and public.payment_receipt_image_path(r.image_url) is not null
    union
    -- Files no receipt uses any more (1 hour grace so an upload that's about
    -- to be submitted is never touched).
    select o.name
      from storage.objects o
     where o.bucket_id = 'payment-receipts'
       and o.created_at < now() - interval '1 hour'
       and not exists (
         select 1 from public.payment_receipts r
          where public.payment_receipt_image_path(r.image_url) = o.name
            and r.image_deleted_at is null
       )
  )
  limit greatest(1, least(coalesce(p_limit, 500), 1000));
$function$;

create or replace function public.mark_payment_receipt_images_deleted(p_paths text[])
 returns void
 language sql
 security definer
 set search_path to 'public'
as $function$
  update public.payment_receipts
     set image_deleted_at = now()
   where image_deleted_at is null
     and public.payment_receipt_image_path(image_url) = any(p_paths);
$function$;

revoke all on function public.expired_payment_receipt_paths(integer) from public, anon, authenticated;
revoke all on function public.mark_payment_receipt_images_deleted(text[]) from public, anon, authenticated;
grant execute on function public.expired_payment_receipt_paths(integer) to service_role;
grant execute on function public.mark_payment_receipt_images_deleted(text[]) to service_role;

notify pgrst, 'reload schema';
