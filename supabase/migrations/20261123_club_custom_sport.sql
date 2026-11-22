-- Clubs can be for a sport the app doesn't list (MMA, boxing, kabaddi…).
-- The creator types it in; sport_id stays null for those clubs.
alter table public.squads
  add column if not exists custom_sport_name text;

alter table public.squads
  drop constraint if exists squads_custom_sport_name_length;
alter table public.squads
  add constraint squads_custom_sport_name_length
  check (custom_sport_name is null or char_length(btrim(custom_sport_name)) between 1 and 40);
