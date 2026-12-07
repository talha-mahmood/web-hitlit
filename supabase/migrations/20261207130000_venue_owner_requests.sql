-- 1) Amenities now belong to the venue (set on Create/Edit Venue) instead of
--    each court. Existing per-court amenities are copied up once so nothing
--    a venue already shows disappears.
alter table public.venues add column if not exists amenities text[] not null default '{}';

update public.venues v
set amenities = sub.list
from (
  select c.venue_id, array_agg(distinct a) as list
  from public.court c, unnest(coalesce(c.amenities, '{}')) a
  group by c.venue_id
) sub
where sub.venue_id = v.id and coalesce(array_length(v.amenities, 1), 0) = 0;

-- 2) "Login as Venue Owner": a signed-in user submits their venue for
--    superadmin approval. Approve creates the venue (owned by them) and makes
--    them an owner; Reject lets them apply again.
create table if not exists public.venue_owner_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  name text not null,
  description text,
  address text,
  city text,
  maps_link text,
  latitude double precision,
  longitude double precision,
  start_time time,
  end_time time,
  contact_phone text,
  whatsapp_number text,
  rules_and_policies text,
  amenities text[] not null default '{}',
  venue_id uuid references public.venues(id) on delete set null,
  rejection_seen boolean not null default false,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists venue_owner_requests_user_idx on public.venue_owner_requests (user_id, created_at desc);
create index if not exists venue_owner_requests_status_idx on public.venue_owner_requests (status, created_at desc);
-- One open request per person at a time.
create unique index if not exists venue_owner_requests_one_pending
  on public.venue_owner_requests (user_id) where status = 'pending';

alter table public.venue_owner_requests enable row level security;

drop policy if exists venue_owner_requests_select on public.venue_owner_requests;
create policy venue_owner_requests_select on public.venue_owner_requests
  for select using (user_id = auth.uid() or public.is_superadmin());

-- Role-conflict rule: an account that was already in use as a normal player
-- account can't be turned into a venue owner — the person must delete that
-- account (Account Settings) and register fresh. An account counts as a
-- venue-owner applicant if it has applied before, or it's brand new (made by
-- the "Login as Venue Owner" sign-in itself, within the last 24 hours).
create or replace function public.venue_owner_eligible()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.type = 'user'
      and (
        exists (select 1 from public.venue_owner_requests r where r.user_id = p.id)
        or p.created_at > now() - interval '24 hours'
      )
  );
$$;
grant execute on function public.venue_owner_eligible() to authenticated;

drop policy if exists venue_owner_requests_insert on public.venue_owner_requests;
create policy venue_owner_requests_insert on public.venue_owner_requests
  for insert with check (user_id = auth.uid() and status = 'pending' and public.venue_owner_eligible());

-- Superadmin edits the submitted details before approving.
drop policy if exists venue_owner_requests_update_superadmin on public.venue_owner_requests;
create policy venue_owner_requests_update_superadmin on public.venue_owner_requests
  for update using (public.is_superadmin()) with check (public.is_superadmin());

-- The applicant acknowledging a rejection (so their next login shows a fresh form).
create or replace function public.ack_venue_owner_rejection(request_id uuid)
returns void language sql security definer set search_path = public as $$
  update public.venue_owner_requests
  set rejection_seen = true, updated_at = now()
  where id = request_id and user_id = auth.uid() and status = 'rejected';
$$;

create or replace function public.approve_venue_owner_request(request_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  r public.venue_owner_requests;
  new_venue_id uuid;
begin
  if not public.is_superadmin() then
    raise exception 'Only a superadmin can approve venue owner requests.';
  end if;
  select * into r from public.venue_owner_requests where id = request_id for update;
  if r.id is null then raise exception 'Request not found.'; end if;
  if r.status <> 'pending' then raise exception 'This request has already been reviewed.'; end if;

  insert into public.venues (
    venue_owner_id, name, description, address, city, maps_link, latitude, longitude,
    start_time, end_time, contact_phone, whatsapp_number, rules_and_policies, amenities, isactive
  ) values (
    r.user_id, r.name, r.description, r.address, r.city, r.maps_link, r.latitude, r.longitude,
    r.start_time, r.end_time, r.contact_phone, r.whatsapp_number, r.rules_and_policies, r.amenities, true
  ) returning id into new_venue_id;

  perform set_config('app.venue_admin_grant', 'true', true);
  update public.profiles set type = 'owner' where id = r.user_id and type = 'user';

  update public.venue_owner_requests
  set status = 'approved', venue_id = new_venue_id, reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
  where id = request_id;

  return new_venue_id;
end;
$$;

create or replace function public.reject_venue_owner_request(request_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_superadmin() then
    raise exception 'Only a superadmin can reject venue owner requests.';
  end if;
  update public.venue_owner_requests
  set status = 'rejected', rejection_seen = false, reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
  where id = request_id and status = 'pending';
  if not found then raise exception 'This request has already been reviewed.'; end if;
end;
$$;

grant execute on function public.ack_venue_owner_rejection(uuid) to authenticated;
grant execute on function public.approve_venue_owner_request(uuid) to authenticated;
grant execute on function public.reject_venue_owner_request(uuid) to authenticated;
