-- ============================================================================
-- Clubs get "Refresh payment receipts monthly", exactly like training camps.
--
-- Only change from the live save_payment_details: the monthly refresh day is
-- now accepted for squads whose group_type is 'training_camp' OR 'club'
-- (was training camps only). The monthly reset and the old-receipt cleanup
-- already work from entity_payment_details.monthly_refresh_day, so they apply
-- to clubs automatically. Safe to re-run.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.save_payment_details(p_type text, p_id uuid, p_bank_name text, p_account_title text, p_account_number text, p_wallet_name text, p_wallet_account_title text, p_wallet_number text, p_individual_entry_fee integer DEFAULT NULL::integer, p_monthly_refresh_day integer DEFAULT NULL::integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

  -- Monthly refresh: training camps and clubs.
  if p_monthly_refresh_day is not null
     and p_type = 'squad'
     and exists (select 1 from squads s where s.id = p_id and s.group_type in ('training_camp', 'club')) then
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
$function$;

notify pgrst, 'reload schema';
