import { supabase } from "../supabase";

export type MemberTournamentEntry = { gameId: string; title: string; iconUrl: string | null; gameDate: string | null };

// Tournaments a player belongs to directly — hosted by them, on one of the
// tournament's team rosters (tournament_team_members), or joined as a
// player (game_players) — not just the ones reachable through a scored
// match their name appears in. Used by the profile's Tournaments tab so a
// tournament the player is only a member of still shows up there.
export async function fetchMemberTournaments(userId: string, sportId?: string | null): Promise<MemberTournamentEntry[]> {
  const [teamMembersRes, gamePlayersRes] = await Promise.all([
    supabase
      .from("tournament_team_members")
      .select("team_id")
      .eq("user_id", userId)
      .eq("status", "JOINED")
      .is("deleted_at", null),
    supabase
      .from("game_players")
      .select("game_id")
      .eq("user_id", userId)
      .eq("status", "JOINED")
      .is("deleted_at", null),
  ]);
  if (teamMembersRes.error) throw new Error(teamMembersRes.error.message);
  if (gamePlayersRes.error) throw new Error(gamePlayersRes.error.message);

  const gameIds = new Set<string>((gamePlayersRes.data ?? []).map((r) => r.game_id));

  const teamIds = Array.from(new Set((teamMembersRes.data ?? []).map((r) => r.team_id)));
  if (teamIds.length > 0) {
    const { data: teams, error: teamsError } = await supabase
      .from("tournament_teams")
      .select("game_id")
      .in("id", teamIds)
      .is("deleted_at", null);
    if (teamsError) throw new Error(teamsError.message);
    (teams ?? []).forEach((t) => gameIds.add(t.game_id));
  }

  // Hosted tournaments plus every membership-derived id, in one query —
  // RLS on `games` still decides what the viewer is allowed to see.
  const idList = Array.from(gameIds);
  const orFilter = idList.length > 0 ? `creator_id.eq.${userId},id.in.(${idList.join(",")})` : `creator_id.eq.${userId}`;
  let query = supabase
    .from("games")
    .select("id, title, icon_url, game_date")
    .eq("game_type", "TOURNAMENT")
    .is("deleted_at", null)
    .or(orFilter)
    .order("game_date", { ascending: false });
  if (sportId) query = query.eq("sport_id", sportId);
  const { data: games, error: gamesError } = await query;
  if (gamesError) throw new Error(gamesError.message);
  return (games ?? []).map((g) => ({ gameId: g.id, title: g.title ?? "Tournament", iconUrl: g.icon_url, gameDate: g.game_date }));
}

// Match-derived tournaments first (unchanged), then any membership-only
// ones not already listed.
export function mergeTournamentEntries<T extends { gameId: string }>(fromMatches: T[], fromMembership: T[]): T[] {
  const seen = new Set(fromMatches.map((t) => t.gameId));
  return [...fromMatches, ...fromMembership.filter((t) => !seen.has(t.gameId))];
}
