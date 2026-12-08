-- ============================================================================
-- Create Game → "Create as a Player" / "Create as a Team".
--
--   'player' (default, every existing game) — players join Team A / Team B
--            one by one ("Join Team"), the host starts out on Team A.
--   'team'   — a whole app team claims each slot with "Add Team", exactly
--            like a tournament's Join tab; the host isn't put on a team.
--
-- The app still creates games if this hasn't been run yet (they just behave
-- as 'player'). Safe to re-run.
-- ============================================================================

alter table public.games
  add column if not exists join_mode text not null default 'player'
    check (join_mode in ('player', 'team'));

notify pgrst, 'reload schema';
