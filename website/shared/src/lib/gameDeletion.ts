// When the host can still delete (call off) a game or tournament: right up
// until scoring has started on any of its matches — independent of whether
// a venue was booked. Deleting is the existing cancel (status → CANCELLED),
// which drops it from every listing.

type ScoredMatchFields = {
  status: string;
  team_b_id: string | null;
  manual_score: unknown;
  cricket_match_id: string | null;
  padel_match_id: string | null;
  tennis_match_id: string | null;
  badminton_match_id: string | null;
  pickleball_match_id: string | null;
  table_tennis_match_id: string | null;
  football_match_id: string | null;
};

// A scorecard was opened for a match, or a result was entered. A bye
// (auto-completed with no opponent) doesn't count.
export function hasScoringStarted(matches: readonly ScoredMatchFields[] | null | undefined): boolean {
  return (matches ?? []).some(
    (m) =>
      !!(m.cricket_match_id || m.padel_match_id || m.tennis_match_id || m.badminton_match_id || m.pickleball_match_id || m.table_tennis_match_id || m.football_match_id) ||
      !!m.manual_score ||
      (m.status === "COMPLETED" && !!m.team_b_id)
  );
}

export function canHostDeleteGame(
  status: string | null | undefined,
  matches: readonly ScoredMatchFields[] | null | undefined
): boolean {
  return (status === "OPEN" || status === "FULL" || status === "ONGOING") && !hasScoringStarted(matches);
}
