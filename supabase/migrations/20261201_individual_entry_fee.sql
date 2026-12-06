-- ============================================================================
-- Individual Entry Fee (optional, whole rupees) for games/tournaments, events
-- and teams/clubs/training camps — stored next to the host's payment details.
-- Run AFTER 20261130_payment_details_and_receipts.sql. Safe to re-run.
-- ============================================================================

alter table public.entity_payment_details
  add column if not exists individual_entry_fee integer
  check (individual_entry_fee is null or (individual_entry_fee >= 0 and individual_entry_fee <= 10000000));

-- Replace the 8-argument version with one that also takes the fee.
drop function if exists public.save_payment_details(text, uuid, text, text, text, text, text, text);
drop function if exists public.save_payment_details(text, uuid, text, text, text, text, text, text, integer);

create or replace function public.save_payment_details(
  p_type text,
  p_id uuid,
  p_bank_name text,
  p_account_title text,
  p_account_number text,
  p_wallet_name text,
  p_wallet_account_title text,
  p_wallet_number text,
  p_individual_entry_fee integer default null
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
begin
  if public.payment_viewer_role(p_type, p_id) <> 'host' then
    raise exception 'Only the host can change payment details';
  end if;

  if v_bank_name is null and v_account_title is null and v_account_number is null
     and v_wallet_name is null and v_wallet_account_title is null and v_wallet_number is null
     and v_fee is null then
    delete from entity_payment_details where entity_type = p_type and entity_id = p_id;
    return;
  end if;

  insert into entity_payment_details as d (
    entity_type, entity_id, bank_name, account_title, account_number,
    wallet_name, wallet_account_title, wallet_number, individual_entry_fee, created_by
  ) values (
    p_type, p_id, v_bank_name, v_account_title, v_account_number,
    v_wallet_name, v_wallet_account_title, v_wallet_number, v_fee, auth.uid()
  )
  on conflict (entity_type, entity_id) do update set
    bank_name = excluded.bank_name,
    account_title = excluded.account_title,
    account_number = excluded.account_number,
    wallet_name = excluded.wallet_name,
    wallet_account_title = excluded.wallet_account_title,
    wallet_number = excluded.wallet_number,
    individual_entry_fee = excluded.individual_entry_fee,
    updated_at = now();
end;
$$;

grant execute on function public.save_payment_details(text, uuid, text, text, text, text, text, text, integer) to authenticated;

-- Make PostgREST see the new column/signature straight away.
notify pgrst, 'reload schema';
