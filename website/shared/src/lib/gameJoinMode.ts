// Games whose Join tab runs the tournament flow: real tournaments, and
// regular games created "as a Team" (games.join_mode = 'team', see
// supabase/migrations/20261208160000_games_join_mode.sql). In both, whole
// teams claim a slot with "Add Team", the entry fee is per team and each
// team's captain pays it.
export function usesTournamentJoinFlow(game: { game_type?: string | null; join_mode?: string | null } | null | undefined): boolean {
  if (!game) return false;
  return game.game_type === "TOURNAMENT" || game.join_mode === "team";
}
