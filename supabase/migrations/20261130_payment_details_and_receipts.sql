-- ============================================================================
-- Payment details + payment receipts for games/tournaments, events and
-- teams/clubs/training camps (squads).
--
--  * entity_payment_details: the host's optional bank / digital-wallet
--    details, one row per game, event or squad (added on the create pages).
--  * payment_receipts: one receipt image per non-host user per entity,
--    status pending -> approved / rejected (+ optional reason, max 100 chars).
--  * payment-receipts storage bucket: each user uploads into their own
--    <user_id>/ folder.
--
-- Every write goes through a SECURITY DEFINER function that checks the
-- caller's role, so the client never writes these tables directly.
-- Run once in the Supabase SQL Editor. Safe to re-run.
-- ============================================================================

-- ── Who is the caller for this game / event / squad? ────────────────────────
-- 'host'    game creator or co-host; event/squad owner or ACTIVE host-role member
-- 'member'  joined (game_players / tournament team JOINED, event/squad ACTIVE)
-- 'pending' has a pending join request
-- 'none'    anyone else (or the entity doesn't exist)
create or replace function public.payment_viewer_role(p_type text, p_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return 'none';
  end if;

  if p_type = 'game' then
    if not exists (select 1 from games g where g.id = p_id and g.deleted_at is null) then
      return 'none';
    end if;
    if exists (
      select 1 from games g
      where g.id = p_id and (g.creator_id = v_uid or v_uid::text = any(coalesce(g.co_host_ids::text[], '{}'::text[])))
    ) then
      return 'host';
    end if;
    if exists (
      select 1 from game_players gp
      where gp.game_id = p_id and gp.user_id = v_uid and gp.status = 'JOINED' and gp.deleted_at is null
    ) or exists (
      select 1 from tournament_team_members m
      join tournament_teams t on t.id = m.team_id
      where t.game_id = p_id and t.deleted_at is null
        and m.user_id = v_uid and m.status = 'JOINED' and m.deleted_at is null
    ) then
      return 'member';
    end if;
    if exists (
      select 1 from game_players gp
      where gp.game_id = p_id and gp.user_id = v_uid and gp.status = 'PENDING' and gp.deleted_at is null
    ) or exists (
      select 1 from tournament_team_members m
      join tournament_teams t on t.id = m.team_id
      where t.game_id = p_id and t.deleted_at is null
        and m.user_id = v_uid and m.status = 'PENDING' and m.deleted_at is null
    ) then
      return 'pending';
    end if;
    return 'none';
  end if;

  if p_type = 'event' then
    if not exists (select 1 from events e where e.id = p_id and e.deleted_at is null) then
      return 'none';
    end if;
    if exists (select 1 from events e where e.id = p_id and e.event_owner_id = v_uid)
       or exists (
         select 1 from event_members em
         where em.event_id = p_id and em.user_id = v_uid and em.status = 'ACTIVE'
           and em.role = 'host' and em.deleted_at is null
       ) then
      return 'host';
    end if;
    if exists (
      select 1 from event_members em
      where em.event_id = p_id and em.user_id = v_uid and em.status = 'ACTIVE' and em.deleted_at is null
    ) then
      return 'member';
    end if;
    if exists (
      select 1 from event_members em
      where em.event_id = p_id and em.user_id = v_uid and em.status = 'PENDING' and em.deleted_at is null
    ) then
      return 'pending';
    end if;
    return 'none';
  end if;

  if p_type = 'squad' then
    if not exists (select 1 from squads s where s.id = p_id and s.deleted_at is null) then
      return 'none';
    end if;
    if exists (select 1 from squads s where s.id = p_id and s.squad_owner_id = v_uid)
       or exists (
         select 1 from squad_members sm
         where sm.squad_id = p_id and sm.user_id = v_uid and sm.status = 'ACTIVE'
           and sm.role = 'host' and sm.deleted_at is null
       ) then
      return 'host';
    end if;
    if exists (
      select 1 from squad_members sm
      where sm.squad_id = p_id and sm.user_id = v_uid and sm.status = 'ACTIVE' and sm.deleted_at is null
    ) then
      return 'member';
    end if;
    if exists (
      select 1 from squad_members sm
      where sm.squad_id = p_id and sm.user_id = v_uid and sm.status = 'PENDING' and sm.deleted_at is null
    ) then
      return 'pending';
    end if;
    return 'none';
  end if;

  return 'none';
end;
$$;

grant execute on function public.payment_viewer_role(text, uuid) to authenticated;

-- ── Tables ──────────────────────────────────────────────────────────────────
create table if not exists public.entity_payment_details (
  entity_type text not null check (entity_type in ('game', 'event', 'squad')),
  entity_id uuid not null,
  bank_name text check (char_length(bank_name) <= 60),
  account_title text check (char_length(account_title) <= 60),
  account_number text check (char_length(account_number) <= 40),
  wallet_name text check (char_length(wallet_name) <= 40),
  wallet_account_title text check (char_length(wallet_account_title) <= 60),
  wallet_number text check (char_length(wallet_number) <= 30),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (entity_type, entity_id)
);

alter table public.entity_payment_details enable row level security;

drop policy if exists entity_payment_details_select on public.entity_payment_details;
create policy entity_payment_details_select on public.entity_payment_details
  for select to authenticated using (true);

create table if not exists public.payment_receipts (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('game', 'event', 'squad')),
  entity_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  image_url text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason text check (char_length(reject_reason) <= 100),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (entity_type, entity_id, user_id)
);

create index if not exists payment_receipts_entity_idx on public.payment_receipts (entity_type, entity_id);

alter table public.payment_receipts enable row level security;

-- Your own receipt always; every receipt if you're the host or a joined member.
drop policy if exists payment_receipts_select on public.payment_receipts;
create policy payment_receipts_select on public.payment_receipts
  for select to authenticated using (
    user_id = auth.uid()
    or public.payment_viewer_role(entity_type, entity_id) in ('host', 'member')
  );

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'payment_receipts'
  ) then
    alter publication supabase_realtime add table public.payment_receipts;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'entity_payment_details'
  ) then
    alter publication supabase_realtime add table public.entity_payment_details;
  end if;
end $$;

-- ── Storage bucket ──────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public) values ('payment-receipts', 'payment-receipts', true)
on conflict (id) do nothing;

drop policy if exists payment_receipts_public_read on storage.objects;
create policy payment_receipts_public_read on storage.objects
  for select to public using (bucket_id = 'payment-receipts');

drop policy if exists payment_receipts_insert_own_folder on storage.objects;
create policy payment_receipts_insert_own_folder on storage.objects
  for insert to authenticated with check (
    bucket_id = 'payment-receipts' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists payment_receipts_delete_own_folder on storage.objects;
create policy payment_receipts_delete_own_folder on storage.objects
  for delete to authenticated using (
    bucket_id = 'payment-receipts' and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ── Host: save payment details (all blank = remove them) ────────────────────
create or replace function public.save_payment_details(
  p_type text,
  p_id uuid,
  p_bank_name text,
  p_account_title text,
  p_account_number text,
  p_wallet_name text,
  p_wallet_account_title text,
  p_wallet_number text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bank_name text := nullif(btrim(coalesce(p_bank_name, '')), '');
  v_account_title text := nullif(btrim(coalesce(p_account_title, '')), '');
  v_account_number text := nullif(btrim(coalesce(p_account_number, '')), '');
  v_wallet_name text := nullif(btrim(coalesce(p_wallet_name, '')), '');
  v_wallet_account_title text := nullif(btrim(coalesce(p_wallet_account_title, '')), '');
  v_wallet_number text := nullif(btrim(coalesce(p_wallet_number, '')), '');
begin
  if public.payment_viewer_role(p_type, p_id) <> 'host' then
    raise exception 'Only the host can change payment details';
  end if;

  if v_bank_name is null and v_account_title is null and v_account_number is null
     and v_wallet_name is null and v_wallet_account_title is null and v_wallet_number is null then
    delete from entity_payment_details where entity_type = p_type and entity_id = p_id;
    return;
  end if;

  insert into entity_payment_details as d (
    entity_type, entity_id, bank_name, account_title, account_number,
    wallet_name, wallet_account_title, wallet_number, created_by
  ) values (
    p_type, p_id, v_bank_name, v_account_title, v_account_number,
    v_wallet_name, v_wallet_account_title, v_wallet_number, auth.uid()
  )
  on conflict (entity_type, entity_id) do update set
    bank_name = excluded.bank_name,
    account_title = excluded.account_title,
    account_number = excluded.account_number,
    wallet_name = excluded.wallet_name,
    wallet_account_title = excluded.wallet_account_title,
    wallet_number = excluded.wallet_number,
    updated_at = now();
end;
$$;

grant execute on function public.save_payment_details(text, uuid, text, text, text, text, text, text) to authenticated;

-- ── Non-host: upload / re-upload a receipt ──────────────────────────────────
create or replace function public.submit_payment_receipt(p_type text, p_id uuid, p_image_url text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := public.payment_viewer_role(p_type, p_id);
begin
  if v_role not in ('member', 'pending') then
    raise exception 'Join first to upload a payment receipt';
  end if;
  if p_image_url is null or position('/payment-receipts/' || auth.uid()::text || '/' in p_image_url) = 0 then
    raise exception 'Invalid receipt image';
  end if;
  if exists (
    select 1 from payment_receipts
    where entity_type = p_type and entity_id = p_id and user_id = auth.uid() and status = 'approved'
  ) then
    raise exception 'Your payment is already approved';
  end if;

  insert into payment_receipts as r (entity_type, entity_id, user_id, image_url, status)
  values (p_type, p_id, auth.uid(), p_image_url, 'pending')
  on conflict (entity_type, entity_id, user_id) do update set
    image_url = excluded.image_url,
    status = 'pending',
    reject_reason = null,
    reviewed_by = null,
    reviewed_at = null,
    updated_at = now();
end;
$$;

grant execute on function public.submit_payment_receipt(text, uuid, text) to authenticated;

-- ── Non-host: cancel own receipt (not once approved) ────────────────────────
create or replace function public.cancel_payment_receipt(p_type text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from payment_receipts
  where entity_type = p_type and entity_id = p_id and user_id = auth.uid() and status <> 'approved';
end;
$$;

grant execute on function public.cancel_payment_receipt(text, uuid) to authenticated;

-- ── Host: approve / reject ──────────────────────────────────────────────────
create or replace function public.review_payment_receipt(p_receipt_id uuid, p_approve boolean, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_receipt payment_receipts%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into v_receipt from payment_receipts where id = p_receipt_id;
  if not found then
    raise exception 'This receipt was removed';
  end if;
  if public.payment_viewer_role(v_receipt.entity_type, v_receipt.entity_id) <> 'host' then
    raise exception 'Only the host can review payment receipts';
  end if;
  if v_reason is not null and char_length(v_reason) > 100 then
    raise exception 'Reason must be 100 characters or less';
  end if;

  update payment_receipts set
    status = case when p_approve then 'approved' else 'rejected' end,
    reject_reason = case when p_approve then null else v_reason end,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    updated_at = now()
  where id = p_receipt_id;
end;
$$;

grant execute on function public.review_payment_receipt(uuid, boolean, text) to authenticated;
