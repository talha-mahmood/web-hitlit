import { isTimeoutError, TIMEOUT_USER_MESSAGE } from "../network/requestTimeout";
import { supabase } from "../supabase";
import { OFFLINE_PATTERN } from "../friendlyError";
import type { Database } from "../../types/database.types";
import type { GoalEvent, PenaltyKick, Phase, Team } from "../footballScoring";

export type FootballMatch = Database["public"]["Tables"]["football_matches"]["Row"];
export type FootballGoalRow = Database["public"]["Tables"]["football_goals"]["Row"];
export type FootballPenaltyKickRow = Database["public"]["Tables"]["football_penalty_kicks"]["Row"];

export type FootballMatchDetail = FootballMatch & {
  football_goals: FootballGoalRow[];
  football_penalty_kicks: FootballPenaltyKickRow[];
};

const MATCH_DETAIL_SELECT = "*, football_goals(*), football_penalty_kicks(*)";

// Same idea as the other sports' friendly-error helpers — raw Postgres/
// PostgREST error text is never something a player should see.
export function friendlyFootballError(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : "";
  if (isTimeoutError(err)) return TIMEOUT_USER_MESSAGE;
  if (OFFLINE_PATTERN.test(message)) {
    return "You're offline — please check your internet connection and try again.";
  }
  if (/duplicate key value|violates unique constraint/i.test(message)) {
    return "That event may have already been recorded — pull to refresh and check the score before continuing.";
  }
  if (!message || /violates|constraint|relation .* does not exist|column .* does not exist|syntax error/i.test(message)) {
    return fallback;
  }
  return message;
}

export async function fetchMyFootballMatches(userId: string): Promise<FootballMatchDetail[]> {
  const { data, error } = await supabase
    .from("football_matches")
    .select(MATCH_DETAIL_SELECT)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as FootballMatchDetail[];
}

// Network-only — no offline fallback here. That lives in
// fetchMatchWithOfflineFallback (matchSnapshot.ts), used by the matching
// useXMatch hook, which needs access to the live query cache to do it
// correctly.
export async function fetchFootballMatch(matchId: string): Promise<FootballMatchDetail> {
  const { data, error } = await supabase
    .from("football_matches")
    .select(MATCH_DETAIL_SELECT)
    .eq("id", matchId)
    .single();
  if (error) throw new Error(error.message);
  return data as unknown as FootballMatchDetail;
}

// "View Scoring" — looks up any match (not just the viewer's own) by its
// short scoring_code, for the read-only FullScorecard view. Relies on the
// football_matches_select_any RLS policy (any signed-in user can SELECT),
// unlike every other read in this file which is implicitly scoped to the
// caller's own matches by the owner-only policy.
export async function findFootballMatchByCode(code: string): Promise<{ id: string } | null> {
  const { data, error } = await supabase
    .from("football_matches")
    .select("id")
    .eq("scoring_code", code.trim().toUpperCase())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function createFootballMatch(params: {
  userId: string;
  teamAName: string;
  teamBName: string;
  teamAPlayers: string[];
  teamBPlayers: string[];
  requiresWinner: boolean;
  halfDurationMinutes: number;
  extraTimePeriodMinutes: number;
  venue?: string;
}): Promise<{ matchId: string }> {
  const startedAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("football_matches")
    .insert({
      user_id: params.userId,
      team_a_name: params.teamAName,
      team_b_name: params.teamBName,
      team_a_players: params.teamAPlayers,
      team_b_players: params.teamBPlayers,
      requires_winner: params.requiresWinner,
      half_duration_minutes: params.halfDurationMinutes,
      extra_time_period_minutes: params.extraTimePeriodMinutes,
      venue: params.venue?.trim() || null,
      // Kicks off immediately — this app has no "scheduled, not yet
      // started" state for any of the other sports either, matches that.
      // Starts paused, though: the clock only actually begins counting
      // once the host taps "Start Time" on the live screen.
      phase: "FIRST_HALF",
      first_half_kickoff_at: startedAt,
      paused_at: startedAt,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return { matchId: data.id };
}

export type RunningPhase = "FIRST_HALF" | "SECOND_HALF" | "EXTRA_TIME_FIRST" | "EXTRA_TIME_SECOND";
export type BreakPhase = "HALF_TIME" | "FULL_TIME" | "EXTRA_TIME_BREAK" | "EXTRA_TIME_FULL_TIME";

// Exported so useFootball.ts's offline optimistic patches can set the exact
// same column a real write would, instead of duplicating (and risking
// drifting from) this mapping.
export const KICKOFF_COLUMN: Record<Exclude<RunningPhase, "FIRST_HALF">, string> = {
  SECOND_HALF: "second_half_kickoff_at",
  EXTRA_TIME_FIRST: "extra_time_first_kickoff_at",
  EXTRA_TIME_SECOND: "extra_time_second_kickoff_at",
};

export const ADDED_MINUTES_COLUMN: Record<RunningPhase, string> = {
  FIRST_HALF: "first_half_added_minutes",
  SECOND_HALF: "second_half_added_minutes",
  EXTRA_TIME_FIRST: "extra_time_first_added_minutes",
  EXTRA_TIME_SECOND: "extra_time_second_added_minutes",
};

// Kicks off the second half, or either extra-time period — records "now"
// as that period's kickoff instant, which is what the continuous match
// clock is measured from. Starts paused, same as the first half: the clock
// only actually begins counting once the host taps "Start Time".
export async function startRunningPeriod(
  matchId: string,
  phase: Exclude<RunningPhase, "FIRST_HALF">,
  // Lets a caller pin this to the moment it actually happened (tap time)
  // rather than whenever the write actually reaches the server — matters
  // if this is queued offline and only sent once back online, same idea as
  // completedAt on completeCricketMatch. Omitted, behaves exactly as before.
  startedAt: string = new Date().toISOString()
): Promise<void> {
  const column = KICKOFF_COLUMN[phase];
  const { error } = await supabase
    .from("football_matches")
    .update({ phase, [column]: startedAt, paused_at: startedAt } as never)
    .eq("id", matchId);
  if (error) throw new Error(error.message);
}

// Ends a running period (first half, second half, or either extra-time
// period), recording the referee's added time and moving to the
// corresponding break/decision phase.
export async function endRunningPeriod(
  matchId: string,
  endingPhase: RunningPhase,
  addedMinutes: number,
  resultingPhase: BreakPhase
): Promise<void> {
  const column = ADDED_MINUTES_COLUMN[endingPhase];
  const { error } = await supabase
    .from("football_matches")
    .update({ phase: resultingPhase, [column]: addedMinutes } as never)
    .eq("id", matchId);
  if (error) throw new Error(error.message);
}

export const RUNNING_KICKOFF_COLUMN: Record<RunningPhase, string> = {
  FIRST_HALF: "first_half_kickoff_at",
  ...KICKOFF_COLUMN,
};

// Freezes the display clock: the live screen stops advancing elapsed time
// the instant this is recorded (it reads the frozen `paused_at` instead of
// the live clock while set).
export async function pauseFootballMatch(matchId: string, pausedAt: string = new Date().toISOString()): Promise<void> {
  const { error } = await supabase.from("football_matches").update({ paused_at: pausedAt }).eq("id", matchId);
  if (error) throw new Error(error.message);
}

// Resumes a paused match by shifting the current running phase's kickoff
// timestamp forward by exactly how long it was paused — this makes the
// paused interval simply not count toward elapsed time, without touching
// any of the elapsed-time math in footballScoring.ts.
export async function resumeFootballMatch(matchId: string, phase: RunningPhase, newKickoffAt: string): Promise<void> {
  const column = RUNNING_KICKOFF_COLUMN[phase];
  const { error } = await supabase
    .from("football_matches")
    .update({ [column]: newKickoffAt, paused_at: null } as never)
    .eq("id", matchId);
  if (error) throw new Error(error.message);
}

export async function startPenalties(matchId: string): Promise<void> {
  const { error } = await supabase.from("football_matches").update({ phase: "PENALTIES" }).eq("id", matchId);
  if (error) throw new Error(error.message);
}

export async function completeFootballMatch(
  matchId: string,
  completion: { winnerTeam: Team | null; isDraw: boolean; resultSummary: string },
  completedAt: string = new Date().toISOString()
): Promise<void> {
  const { error } = await supabase
    .from("football_matches")
    .update({
      phase: "COMPLETE",
      status: "COMPLETED",
      winner_team: completion.winnerTeam,
      is_draw: completion.isDraw,
      result_summary: completion.resultSummary,
      completed_at: completedAt,
    })
    .eq("id", matchId);
  if (error) throw new Error(error.message);
}

export async function deleteFootballMatch(matchId: string): Promise<void> {
  const { error } = await supabase.from("football_matches").delete().eq("id", matchId);
  if (error) throw new Error(error.message);
}

// Returns the inserted row's real id so the caller can swap it into the
// already-showing optimistic row in place, instead of invalidating (and so
// refetching) the whole match on every single goal — which could race a
// second refetch from whichever goal got tapped next and occasionally
// resolve out of order, briefly reverting the score before it self-corrected.
export async function addFootballGoal(
  matchId: string,
  seq: number,
  team: Team,
  phase: Phase,
  minuteLabel: string,
  scorerName?: string | null,
  assistName?: string | null
): Promise<{ id: string }> {
  const { data, error } = await supabase
    .from("football_goals")
    .insert({ match_id: matchId, seq, team, phase, minute_label: minuteLabel, scorer_name: scorerName ?? null, assist_name: assistName ?? null })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { id: data.id };
}

export async function deleteLastFootballGoal(matchId: string, seq: number): Promise<void> {
  const { error } = await supabase.from("football_goals").delete().eq("match_id", matchId).eq("seq", seq);
  if (error) throw new Error(error.message);
}

// Same reasoning as addFootballGoal above.
export async function addPenaltyKick(matchId: string, seq: number, team: Team, scored: boolean): Promise<{ id: string }> {
  const { data, error } = await supabase
    .from("football_penalty_kicks")
    .insert({ match_id: matchId, seq, team, scored })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { id: data.id };
}

export async function deleteLastPenaltyKick(matchId: string, seq: number): Promise<void> {
  const { error } = await supabase.from("football_penalty_kicks").delete().eq("match_id", matchId).eq("seq", seq);
  if (error) throw new Error(error.message);
}

export function goalRowToEvent(row: FootballGoalRow): GoalEvent {
  return {
    seq: row.seq,
    team: row.team as Team,
    phase: row.phase as Phase,
    minuteLabel: row.minute_label,
    scorerName: row.scorer_name,
    assistName: row.assist_name,
  };
}

export function penaltyKickRowToEvent(row: FootballPenaltyKickRow): PenaltyKick {
  return { seq: row.seq, team: row.team as Team, scored: row.scored };
}
