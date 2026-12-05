import { useQuery } from "@tanstack/react-query";
import { fetchTournamentCricketStats } from "../lib/tournamentCricketStats";
import type { TournamentMatch } from "../lib/api/tournamentMatches";

// Cricket-only tournament-wide Statistics tab data (most runs/wickets,
// partnerships, fastest 50/100, etc.) — same shape of hook as
// useTournamentNRR: keyed on the tournament's completed+linked cricket
// match ids, so it only (re)fetches once there's something eligible to
// aggregate, and refetches exactly when a new result lands.
export function useTournamentCricketStats(gameId: string, matches: TournamentMatch[] | undefined) {
  const cricketMatchIds = (matches ?? [])
    .filter((m) => m.status === "COMPLETED" && m.cricket_match_id)
    .map((m) => m.cricket_match_id as string)
    .sort();
  return useQuery({
    queryKey: ["tournamentCricketStats", gameId, cricketMatchIds],
    queryFn: () => fetchTournamentCricketStats(matches ?? []),
    enabled: cricketMatchIds.length > 0,
    staleTime: 30_000,
  });
}
