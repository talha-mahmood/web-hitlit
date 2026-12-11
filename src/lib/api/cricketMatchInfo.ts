import { supabase } from "../supabase";

// Everything the Live Scoring "Info" tab shows beyond the cricket_matches
// row itself: the game/tournament it was started from (if any), that
// match's group/stage, both teams' logos, the assigned scorer, the
// scorer's name and the sub-sport (Hard Ball / Tape Ball).
export type CricketMatchInfo = {
  tournamentMatchId: string | null;
  gameId: string | null;
  gameTitle: string | null;
  isTournament: boolean;
  clubName: string | null;
  stageLabel: string | null;
  scheduledAt: string | null;
  venueName: string | null;
  teamAIconUrl: string | null;
  teamBIconUrl: string | null;
  assignedScorerId: string | null;
  scorerName: string | null;
  sportName: string | null;
};

type LinkedRow = {
  id: string;
  game_id: string;
  round: number;
  manual_stage_name: string | null;
  scheduled_at: string | null;
  venue_name: string | null;
  scorer_user_id: string | null;
  pool: { name: string } | null;
  team_a: { filled_by_squad: { icon_url: string | null } | null } | null;
  team_b: { filled_by_squad: { icon_url: string | null } | null } | null;
  game: {
    title: string | null;
    game_type: string | null;
    club: { name: string | null; group_type: string | null } | null;
  } | null;
};

export async function fetchCricketMatchInfo(
  cricketMatchId: string,
  ownerId: string,
  sportId: string | null
): Promise<CricketMatchInfo> {
  const { data, error } = await supabase
    .from("tournament_matches")
    .select(
      "id, game_id, round, manual_stage_name, scheduled_at, venue_name, scorer_user_id, " +
        "pool:tournament_pools!tournament_matches_pool_id_fkey(name), " +
        "team_a:tournament_teams!tournament_matches_team_a_id_fkey(filled_by_squad:squads!tournament_teams_filled_by_squad_id_fkey(icon_url)), " +
        "team_b:tournament_teams!tournament_matches_team_b_id_fkey(filled_by_squad:squads!tournament_teams_filled_by_squad_id_fkey(icon_url)), " +
        "game:games!tournament_matches_game_id_fkey(title, game_type, club:squads!games_squad_id_fkey(name, group_type))"
    )
    .eq("cricket_match_id", cricketMatchId)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const linked = data as unknown as LinkedRow | null;

  const scorerId = linked?.scorer_user_id ?? ownerId;
  const [{ data: scorer }, { data: sport }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", scorerId).maybeSingle(),
    sportId ? supabase.from("sports").select("name").eq("id", sportId).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const isTournament = linked?.game?.game_type === "TOURNAMENT";
  const stageLabel = linked
    ? linked.pool?.name
      ? `${linked.pool.name} Match`
      : linked.manual_stage_name
        ? `${linked.manual_stage_name} Match`
        : isTournament
          ? `Round ${linked.round} Match`
          : "Friendly Match"
    : null;

  return {
    tournamentMatchId: linked?.id ?? null,
    gameId: linked?.game_id ?? null,
    gameTitle: linked?.game?.title?.trim() || null,
    isTournament,
    clubName: linked?.game?.club?.name?.trim() || null,
    stageLabel,
    scheduledAt: linked?.scheduled_at ?? null,
    venueName: linked?.venue_name ?? null,
    teamAIconUrl: linked?.team_a?.filled_by_squad?.icon_url ?? null,
    teamBIconUrl: linked?.team_b?.filled_by_squad?.icon_url ?? null,
    assignedScorerId: linked?.scorer_user_id ?? null,
    scorerName: (scorer as { full_name: string | null } | null)?.full_name ?? null,
    sportName: (sport as { name: string } | null)?.name ?? null,
  };
}

export type HeadToHeadMatch = {
  id: string;
  team_a_name: string;
  team_b_name: string;
  result_summary: string | null;
  created_at: string;
  completed_at: string | null;
  format: string;
  overs_limit: number;
};

// Every completed scorecard between these two team names (either order),
// newest first — the Info tab's Head To Head list.
export async function fetchCricketHeadToHead(teamA: string, teamB: string): Promise<HeadToHeadMatch[]> {
  const select = "id, team_a_name, team_b_name, result_summary, created_at, completed_at, format, overs_limit";
  const [ab, ba] = await Promise.all([
    supabase.from("cricket_matches").select(select).ilike("team_a_name", teamA).ilike("team_b_name", teamB).eq("status", "COMPLETED"),
    supabase.from("cricket_matches").select(select).ilike("team_a_name", teamB).ilike("team_b_name", teamA).eq("status", "COMPLETED"),
  ]);
  if (ab.error) throw new Error(ab.error.message);
  if (ba.error) throw new Error(ba.error.message);
  return [...(ab.data ?? []), ...(ba.data ?? [])].sort(
    (x, y) => new Date(y.completed_at ?? y.created_at).getTime() - new Date(x.completed_at ?? x.created_at).getTime()
  );
}
