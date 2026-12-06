import { isTimeoutError, TIMEOUT_USER_MESSAGE } from "../network/requestTimeout";
import { supabase } from "../supabase";
import { OFFLINE_PATTERN } from "../friendlyError";
import type { Database } from "../../types/database.types";
import type { MatchFormat, PlayMode, PointEvent, Player } from "../tennisScoring";

export type TennisMatch = Database["public"]["Tables"]["tennis_matches"]["Row"];
export type TennisPointRow = Database["public"]["Tables"]["tennis_points"]["Row"];

export type TennisMatchDetail = TennisMatch & { tennis_points: TennisPointRow[] };

const MATCH_DETAIL_SELECT = "*, tennis_points(*)";

// Same idea as friendlyCricketError/friendlyPadelError — raw Postgres/
// PostgREST error text is never something a player should see.
export function friendlyTennisError(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : "";
  if (isTimeoutError(err)) return TIMEOUT_USER_MESSAGE;
  if (OFFLINE_PATTERN.test(message)) {
    return "You're offline — please check your internet connection and try again.";
  }
  if (/duplicate key value|violates unique constraint/i.test(message)) {
    return "That point may have already been recorded — pull to refresh and check the score before scoring the next one.";
  }
  if (!message || /violates|constraint|relation .* does not exist|column .* does not exist|syntax error/i.test(message)) {
    return fallback;
  }
  return message;
}

export async function fetchMyTennisMatches(userId: string): Promise<TennisMatchDetail[]> {
  const { data, error } = await supabase
    .from("tennis_matches")
    .select(MATCH_DETAIL_SELECT)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as TennisMatchDetail[];
}

// Network-only — no offline fallback here. That lives in
// fetchMatchWithOfflineFallback (matchSnapshot.ts), used by the matching
// useXMatch hook, which needs access to the live query cache to do it
// correctly.
export async function fetchTennisMatch(matchId: string): Promise<TennisMatchDetail> {
  const { data, error } = await supabase
    .from("tennis_matches")
    .select(MATCH_DETAIL_SELECT)
    .eq("id", matchId)
    .single();
  if (error) throw new Error(error.message);
  return data as unknown as TennisMatchDetail;
}

// "View Scoring" — looks up any match (not just the viewer's own) by its
// short scoring_code, for the read-only FullScorecard view. Relies on the
// tennis_matches_select_any RLS policy (any signed-in user can SELECT),
// unlike every other read in this file which is implicitly scoped to the
// caller's own matches by the owner-only policy.
export async function findTennisMatchByCode(code: string): Promise<{ id: string } | null> {
  const { data, error } = await supabase
    .from("tennis_matches")
    .select("id")
    .eq("scoring_code", code.trim().toUpperCase())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function createTennisMatch(params: {
  userId: string;
  playerAName: string;
  playerBName: string;
  playerAPlayers: string[];
  playerBPlayers: string[];
  format: MatchFormat;
  firstServer: Player;
  gamesPerSet: number;
  playMode: PlayMode;
  playerAServerIndex: 0 | 1;
  playerBServerIndex: 0 | 1;
  venue?: string;
}): Promise<{ matchId: string }> {
  const { data, error } = await supabase
    .from("tennis_matches")
    .insert({
      user_id: params.userId,
      player_a_name: params.playerAName,
      player_b_name: params.playerBName,
      player_a_players: params.playerAPlayers,
      player_b_players: params.playerBPlayers,
      format: params.format,
      first_server: params.firstServer,
      games_per_set: params.gamesPerSet,
      play_mode: params.playMode,
      player_a_server_index: params.playerAServerIndex,
      player_b_server_index: params.playerBServerIndex,
      venue: params.venue?.trim() || null,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return { matchId: data.id };
}

export async function completeTennisMatch(matchId: string, winnerPlayer: Player, resultSummary: string): Promise<void> {
  const { error } = await supabase
    .from("tennis_matches")
    .update({
      status: "COMPLETED",
      winner_player: winnerPlayer,
      result_summary: resultSummary,
      completed_at: new Date().toISOString(),
    })
    .eq("id", matchId);
  if (error) throw new Error(error.message);
}

export async function deleteTennisMatch(matchId: string): Promise<void> {
  const { error } = await supabase.from("tennis_matches").delete().eq("id", matchId);
  if (error) throw new Error(error.message);
}

// Returns the inserted row's real id so the caller can swap it into the
// already-showing optimistic row in place, instead of invalidating (and so
// refetching) the whole match on every single point — which could race a
// second refetch from whichever point got tapped next and occasionally
// resolve out of order, briefly reverting the score before it self-corrected.
export async function addTennisPoint(matchId: string, seq: number, winner: Player): Promise<{ id: string }> {
  const { data, error } = await supabase
    .from("tennis_points")
    .insert({ match_id: matchId, seq, winner })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { id: data.id };
}

export async function deleteLastTennisPoint(matchId: string, seq: number): Promise<void> {
  const { error } = await supabase.from("tennis_points").delete().eq("match_id", matchId).eq("seq", seq);
  if (error) throw new Error(error.message);
}

export function pointRowToEvent(row: TennisPointRow): PointEvent {
  return { seq: row.seq, winner: row.winner as Player };
}
