import type { GameListItem } from "./api/games";
import type { AddTeamParams } from "../navigation/addTeamTypes";

// "Join as Team" from a game/tournament card — opens the same Add Team flow
// the host uses on an empty team slot (AddTeamScreen → the
// squad_fill_tournament_team RPC, which checks everything server-side).
// Picks the first team slot that's still empty (no joined players, same rule
// as the match card's own "Add Team" button). Null when no slot is empty.
export function joinAsTeamParams(game: GameListItem): AddTeamParams | null {
  const activeTeams = game.tournament_teams
    .filter((t) => t.status !== "REJECTED")
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const joinedOf = (t: (typeof activeTeams)[number]) =>
    t.tournament_team_members.filter((m) => m.status === "JOINED" && !m.deleted_at);
  const emptySlot = activeTeams.find((t) => joinedOf(t).length === 0);
  if (!emptySlot) return null;
  return {
    gameId: game.id,
    teamId: emptySlot.id,
    requiredSize: game.players_per_team ?? 0,
    excludeUserIds: activeTeams.flatMap((t) => joinedOf(t).map((m) => m.user_id).filter((id): id is string => !!id)),
    gameGender: game.gender,
  };
}
