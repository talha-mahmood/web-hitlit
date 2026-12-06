import { isTimeoutError, TIMEOUT_USER_MESSAGE } from "../network/requestTimeout";
import { supabase } from "../supabase";
import { OFFLINE_PATTERN } from "../friendlyError";
import type { Database } from "../../types/database.types";
import type { PlayMode, RallyEvent, ScoringMode, Team } from "../pickleballScoring";

export type PickleballMatch = Database["public"]["Tables"]["pickleball_matches"]["Row"];
export type PickleballRallyRow = Database["public"]["Tables"]["pickleball_rallies"]["Row"];

export type PickleballMatchDetail = PickleballMatch & { pickleball_rallies: PickleballRallyRow[] };

const MATCH_DETAIL_SELECT = "*, pickleball_rallies(*)";

// Same idea as friendlyCricketError/friendlyPadelError/friendlyTennisError
// — raw Postgres/PostgREST error text is never something a player should see.
export function friendlyPickleballError(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : "";
  if (isTimeoutError(err)) return TIMEOUT_USER_MESSAGE;
  if (OFFLINE_PATTERN.test(message)) {
    return "You're offline — please check your internet connection and try again.";
  }
  if (/duplicate key value|violates unique constraint/i.test(message)) {
    return "That rally may have already been recorded — pull to refresh and check the score before scoring the next one.";
  }
  if (!message || /violates|constraint|relation .* does not exist|column .* does not exist|syntax error/i.test(message)) {
    return fallback;
  }
  return message;
}

export async function fetchMyPickleballMatches(userId: string): Promise<PickleballMatchDetail[]> {
  const { data, error } = await supabase
    .from("pickleball_matches")
    .select(MATCH_DETAIL_SELECT)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as PickleballMatchDetail[];
}

// Network-only — no offline fallback here. That lives in
// fetchMatchWithOfflineFallback (matchSnapshot.ts), used by the matching
// useXMatch hook, which needs access to the live query cache to do it
// correctly.
export async function fetchPickleballMatch(matchId: string): Promise<PickleballMatchDetail> {
  const { data, error } = await supabase
    .from("pickleball_matches")
    .select(MATCH_DETAIL_SELECT)
    .eq("id", matchId)
    .single();
  if (error) throw new Error(error.message);
  return data as unknown as PickleballMatchDetail;
}

// "View Scoring" — looks up any match (not just the viewer's own) by its
// short scoring_code, for the read-only FullScorecard view. Relies on the
// pickleball_matches_select_any RLS policy (any signed-in user can SELECT),
// unlike every other read in this file which is implicitly scoped to the
// caller's own matches by the owner-only policy.
export async function findPickleballMatchByCode(code: string): Promise<{ id: string } | null> {
  const { data, error } = await supabase
    .from("pickleball_matches")
    .select("id")
    .eq("scoring_code", code.trim().toUpperCase())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function createPickleballMatch(params: {
  userId: string;
  teamAName: string;
  teamBName: string;
  teamAPlayers: string[];
  teamBPlayers: string[];
  scoringMode: ScoringMode;
  playMode: PlayMode;
  firstServingTeam: Team;
  pointsToWin: number;
  gamesToWin: number;
  venue?: string;
}): Promise<{ matchId: string }> {
  const { data, error } = await supabase
    .from("pickleball_matches")
    .insert({
      user_id: params.userId,
      team_a_name: params.teamAName,
      team_b_name: params.teamBName,
      team_a_players: params.teamAPlayers,
      team_b_players: params.teamBPlayers,
      scoring_mode: params.scoringMode,
      play_mode: params.playMode,
      first_serving_team: params.firstServingTeam,
      points_to_win: params.pointsToWin,
      games_to_win: params.gamesToWin,
      venue: params.venue?.trim() || null,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return { matchId: data.id };
}

export async function completePickleballMatch(matchId: string, winnerTeam: Team, resultSummary: string): Promise<void> {
  const { error } = await supabase
    .from("pickleball_matches")
    .update({
      status: "COMPLETED",
      winner_team: winnerTeam,
      result_summary: resultSummary,
      completed_at: new Date().toISOString(),
    })
    .eq("id", matchId);
  if (error) throw new Error(error.message);
}

export async function deletePickleballMatch(matchId: string): Promise<void> {
  const { error } = await supabase.from("pickleball_matches").delete().eq("id", matchId);
  if (error) throw new Error(error.message);
}

// Returns the inserted row's real id so the caller can swap it into the
// already-showing optimistic row in place, instead of invalidating (and so
// refetching) the whole match on every single point — which could race a
// second refetch from whichever point got tapped next and occasionally
// resolve out of order, briefly reverting the score before it self-corrected.
export async function addPickleballRally(matchId: string, seq: number, winner: Team): Promise<{ id: string }> {
  const { data, error } = await supabase
    .from("pickleball_rallies")
    .insert({ match_id: matchId, seq, winner })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { id: data.id };
}

export async function deleteLastPickleballRally(matchId: string, seq: number): Promise<void> {
  const { error } = await supabase.from("pickleball_rallies").delete().eq("match_id", matchId).eq("seq", seq);
  if (error) throw new Error(error.message);
}

export function rallyRowToEvent(row: PickleballRallyRow): RallyEvent {
  return { seq: row.seq, winner: row.winner as Team };
}
