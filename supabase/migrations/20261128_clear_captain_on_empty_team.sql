-- "Add Team" fails with "This team already has a captain — it is not empty."
-- on a team slot that has no players.
--
-- Why: the first player to join an empty slot becomes its captain
-- (claim_team_on_first_join). When every player later leaves or is removed,
-- the captain was never cleared, so the slot looks empty in the app (0
-- players, "Add Team" shown) but squad_fill_tournament_team — which only
-- claims a slot whose captain_id is null — refuses it.
--
-- Fix: once a still-forming team has no joined players left, it becomes a
-- truly empty slot again (no captain, not tied to any group) — the same reset
-- reject_team_request already does. Plus a one-time cleanup of slots that are
-- already stuck like this.
--
-- Run this whole file once in the Supabase SQL editor.

create or replace function public.release_empty_team_slot()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_team_id uuid := coalesce(new.team_id, old.team_id);
begin
  if not exists (
    select 1 from public.tournament_team_members m
     where m.team_id = v_team_id
       and m.status = 'JOINED'
       and m.deleted_at is null
  ) then
    update public.tournament_teams
       set captain_id = null,
           filled_by_squad_id = null
     where id = v_team_id
       and status = 'FORMING'
       and (captain_id is not null or filled_by_squad_id is not null);
  end if;
  return null;
end;
$$;

drop trigger if exists tournament_team_members_release_empty_slot on public.tournament_team_members;
create trigger tournament_team_members_release_empty_slot
  after update or delete on public.tournament_team_members
  for each row execute function public.release_empty_team_slot();

-- One-time cleanup: slots that are already empty but still have a captain.
update public.tournament_teams t
   set captain_id = null,
       filled_by_squad_id = null
 where t.status = 'FORMING'
   and t.deleted_at is null
   and (t.captain_id is not null or t.filled_by_squad_id is not null)
   and not exists (
     select 1 from public.tournament_team_members m
      where m.team_id = t.id
        and m.status = 'JOINED'
        and m.deleted_at is null
   );

notify pgrst, 'reload schema';
