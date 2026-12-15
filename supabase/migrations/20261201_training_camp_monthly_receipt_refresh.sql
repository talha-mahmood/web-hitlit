-- ============================================================================
-- Training camps: "Refresh payment receipts monthly".
-- The host picks a day of the month (1–31). On that day every month (Pakistan
-- time; a day past the month's end — e.g. 31 in February — means the month's
-- last day) all of that camp's payment receipts are removed, so every member
-- sees "Upload Payment Receipt" again.
-- Run AFTER 20261130_payment_details_and_receipts.sql and
-- 20261201_individual_entry_fee.sql. Safe to re-run.
-- ============================================================================

alter table public.entity_payment_details
  add column if not exists monthly_refresh_day smallint
    check (monthly_refresh_day is null or monthly_refresh_day between 1 and 31),
  add column if not exists last_receipts_refresh date;

-- ── save_payment_details: + p_monthly_refresh_day ───────────────────────────
drop function if exists public.save_payment_details(text, uuid, text, text, text, text, text, text);
drop function if exists public.save_payment_details(text, uuid, text, text, text, text, text, text, integer);
drop function if exists public.save_payment_details(text, uuid, text, text, text, text, text, text, integer, integer);

create or replace function public.save_payment_details(
  p_type text,
  p_id uuid,
  p_bank_name text,
  p_account_title text,
  p_account_number text,
  p_wallet_name text,
  p_wallet_account_title text,
  p_wallet_number text,
  p_individual_entry_fee integer default null,
  p_monthly_refresh_day integer default null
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
  v_fee integer := case when p_individual_entry_fee is null or p_individual_entry_fee <= 0 then null else p_individual_entry_fee end;
  v_refresh_day smallint := null;
  v_today date := (now() at time zone 'Asia/Karachi')::date;
begin
  if public.payment_viewer_role(p_type, p_id) <> 'host' then
    raise exception 'Only the host can change payment details';
  end if;

  -- Monthly refresh is a training-camp-only option.
  if p_monthly_refresh_day is not null
     and p_type = 'squad'
     and exists (select 1 from squads s where s.id = p_id and s.group_type = 'training_camp') then
    if p_monthly_refresh_day < 1 or p_monthly_refresh_day > 31 then
      raise exception 'Choose a day between 1 and 31';
    end if;
    v_refresh_day := p_monthly_refresh_day;
  end if;

  if v_bank_name is null and v_account_title is null and v_account_number is null
     and v_wallet_name is null and v_wallet_account_title is null and v_wallet_number is null
     and v_fee is null then
    delete from entity_payment_details where entity_type = p_type and entity_id = p_id;
    return;
  end if;

  insert into entity_payment_details as d (
    entity_type, entity_id, bank_name, account_title, account_number,
    wallet_name, wallet_account_title, wallet_number, individual_entry_fee,
    monthly_refresh_day, last_receipts_refresh, created_by
  ) values (
    p_type, p_id, v_bank_name, v_account_title, v_account_number,
    v_wallet_name, v_wallet_account_title, v_wallet_number, v_fee,
    -- Setting/changing the day never wipes receipts on the same day it's saved.
    v_refresh_day, case when v_refresh_day is not null then v_today end, auth.uid()
  )
  on conflict (entity_type, entity_id) do update set
    bank_name = excluded.bank_name,
    account_title = excluded.account_title,
    account_number = excluded.account_number,
    wallet_name = excluded.wallet_name,
    wallet_account_title = excluded.wallet_account_title,
    wallet_number = excluded.wallet_number,
    individual_entry_fee = excluded.individual_entry_fee,
    monthly_refresh_day = excluded.monthly_refresh_day,
    last_receipts_refresh = case
      when excluded.monthly_refresh_day is distinct from d.monthly_refresh_day then excluded.last_receipts_refresh
      else d.last_receipts_refresh
    end,
    updated_at = now();
end;
$$;

grant execute on function public.save_payment_details(text, uuid, text, text, text, text, text, text, integer, integer) to authenticated;

-- ── The monthly refresh itself ──────────────────────────────────────────────
create or replace function public.refresh_monthly_payment_receipts()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Karachi')::date;
  v_last_day int := extract(day from (date_trunc('month', v_today) + interval '1 month - 1 day'))::int;
  v_dom int := extract(day from v_today)::int;
begin
  with due as (
    update entity_payment_details d
       set last_receipts_refresh = v_today, updated_at = now()
     where d.monthly_refresh_day is not null
       and least(d.monthly_refresh_day::int, v_last_day) = v_dom
       and (d.last_receipts_refresh is null or d.last_receipts_refresh < v_today)
    returning d.entity_type, d.entity_id
  )
  delete from payment_receipts r
   using due
   where r.entity_type = due.entity_type and r.entity_id = due.entity_id;
end;
$$;

revoke all on function public.refresh_monthly_payment_receipts() from public, anon, authenticated;

-- Hourly (it only acts once per camp per day), so a missed run catches up.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'refresh-monthly-payment-receipts') then
    perform cron.unschedule('refresh-monthly-payment-receipts');
  end if;
end $$;
select cron.schedule('refresh-monthly-payment-receipts', '5 * * * *', 'select public.refresh_monthly_payment_receipts();');

notify pgrst, 'reload schema';
