import { supabase } from "../supabase";
import { fetchTournamentMatchByCricketMatchId, type TournamentMatch } from "./tournamentMatches";

// Everything the Live Scoring screen knows about a cricket match beyond its
// own scorecard row: the tournament/game match it's linked to (if any —
// a quick Scorecard-tab match has none), that game's details, and who
// scores it. Drives the Match Centre's Info tab and the "only the assigned
// scorer can score" rule.
export type CricketMatchContext = {
  tournamentMatch: TournamentMatch | null;
  game: {
    id: string;
    title: string;
    isTournament: boolean;
    season: string | null;
    playersPerTeam: number | null;
  } | null;
  clubName: string | null;
  poolName: string | null;
  sportName: string | null;
  // The assigned scorer (tournament/game match) — null when none is set.
  assignedScorerId: string | null;
  // Who scores this match: the assigned scorer, else whoever created the
  // scorecard.
  scorerName: string | null;
};

async function profileName(userId: string | null): Promise<string | null> {
  if (!userId) return null;
  const { data } = await supabase.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  return (data as { full_name: string | null } | null)?.full_name ?? null;
}

export async function fetchCricketMatchContext(
  cricketMatchId: string,
  ownerId: string,
  sportId: string | null
): Promise<CricketMatchContext> {
  const tournamentMatch = await fetchTournamentMatchByCricketMatchId(cricketMatchId);

  let game: CricketMatchContext["game"] = null;
  let squadId: string | null = null;
  let gameSportId: string | null = null;
  if (tournamentMatch) {
    const { data, error } = await supabase
      .from("games")
      .select("id, title, game_type, season, players_per_team, squad_id, sport_id")
      .eq("id", tournamentMatch.game_id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const g = data as {
      id: string;
      title: string | null;
      game_type: string | null;
      season: string | null;
      players_per_team: number | null;
      squad_id: string | null;
      sport_id: string | null;
    } | null;
    if (g) {
      game = {
        id: g.id,
        title: g.title?.trim() || "—",
        isTournament: g.game_type === "TOURNAMENT",
        season: g.season?.trim() || null,
        playersPerTeam: g.players_per_team,
      };
      squadId = g.squad_id;
      gameSportId = g.sport_id;
    }
  }

  const [clubName, poolName, sportName, scorerName] = await Promise.all([
    squadId
      ? supabase.from("squads").select("name").eq("id", squadId).maybeSingle().then(({ data }) => (data as { name: string } | null)?.name ?? null)
      : Promise.resolve(null),
    tournamentMatch?.pool_id
      ? supabase
          .from("tournament_pools")
          .select("name")
          .eq("id", tournamentMatch.pool_id)
          .maybeSingle()
          .then(({ data }) => (data as { name: string } | null)?.name ?? null)
      : Promise.resolve(null),
    (sportId ?? gameSportId)
      ? supabase
          .from("sports")
          .select("name")
          .eq("id", (sportId ?? gameSportId) as string)
          .maybeSingle()
          .then(({ data }) => (data as { name: string } | null)?.name ?? null)
      : Promise.resolve(null),
    profileName(tournamentMatch?.scorer_user_id ?? ownerId),
  ]);

  return {
    tournamentMatch,
    game,
    clubName,
    poolName,
    sportName,
    assignedScorerId: tournamentMatch?.scorer_user_id ?? null,
    scorerName,
  };
}

export type HeadToHeadMatch = {
  id: string;
  teamAName: string;
  teamBName: string;
  resultSummary: string | null;
  completedAt: string | null;
  createdAt: string;
};

// Every other completed scorecard between these two team names (either side
// batting first), newest first — the Info tab's Head To Head.
export async function fetchCricketHeadToHead(
  teamAName: string,
  teamBName: string,
  excludeMatchId: string
): Promise<HeadToHeadMatch[]> {
  const select = "id, team_a_name, team_b_name, result_summary, completed_at, created_at";
  const [ab, ba] = await Promise.all([
    supabase.from("cricket_matches").select(select).eq("status", "COMPLETED").eq("team_a_name", teamAName).eq("team_b_name", teamBName).limit(50),
    supabase.from("cricket_matches").select(select).eq("status", "COMPLETED").eq("team_a_name", teamBName).eq("team_b_name", teamAName).limit(50),
  ]);
  if (ab.error) throw new Error(ab.error.message);
  if (ba.error) throw new Error(ba.error.message);
  type Row = { id: string; team_a_name: string; team_b_name: string; result_summary: string | null; completed_at: string | null; created_at: string };
  return ([...(ab.data ?? []), ...(ba.data ?? [])] as Row[])
    .filter((r) => r.id !== excludeMatchId)
    .map((r) => ({
      id: r.id,
      teamAName: r.team_a_name,
      teamBName: r.team_b_name,
      resultSummary: r.result_summary,
      completedAt: r.completed_at,
      createdAt: r.created_at,
    }))
    .sort((a, b) => new Date(b.completedAt ?? b.createdAt).getTime() - new Date(a.completedAt ?? a.createdAt).getTime());
}
