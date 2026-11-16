// Tournament-wide cricket stats (Statistics tab on the Tournament Hub
// screen) — the tournament-scoped sibling of playerCricketStats.ts/
// squadCricketStats.ts. Reuses every low-level primitive from
// playerCricketStats.ts (computePlayerFigures, aggregateBatting/Bowling/
// Fielding) rather than reinventing them, plus the three new pure
// algorithms in tournamentCricketMilestones.ts (fastest 50/100,
// single-innings bests, tournament-wide partnerships) — split into that
// separate dependency-free module so they stay unit-testable under this
// project's jest config; see that file's header comment for why.
import type { CricketMatchDetail } from "./api/cricket";
import { fetchCricketMatchesForNRR } from "./api/cricket";
import {
  type BattingTotals,
  type BowlingTotals,
  type FieldingTotals,
  computePlayerFigures,
  aggregateBatting,
  aggregateBowling,
  aggregateFielding,
} from "./playerCricketStats";
import { fastestMilestonesForPlayer, singleInningsBests, tournamentPartnerships, type TournamentPartnershipRow } from "./tournamentCricketMilestones";
import type { TournamentMatch } from "./api/tournamentMatches";

export type { TournamentPartnershipRow } from "./tournamentCricketMilestones";

export type TournamentPlayerRow = {
  name: string;
  teamName: string;
  batting: BattingTotals;
  bowling: BowlingTotals;
  fielding: FieldingTotals;
  // Single-innings bests — distinct from the aggregate totals above, which
  // sum across every innings. Not tracked anywhere else in the codebase.
  mostSixesInnings: number;
  mostFoursInnings: number;
  bestInningsEconomy: number | null; // null = never bowled a legal ball
  fastestFifty: number | null; // balls faced to reach 50; null = never reached it
  fastestHundred: number | null;
};

export type TournamentCricketStats = {
  players: TournamentPlayerRow[];
  partnerships: TournamentPartnershipRow[];
};

type EligibleMatch = TournamentMatch & { cricket_match_id: string };

function isEligible(m: TournamentMatch): m is EligibleMatch {
  return m.status === "COMPLETED" && !!m.cricket_match_id;
}

// Pure computation over already-fetched data — the network-free half of
// fetchTournamentCricketStats below, so it can be driven directly from a
// synthetic CricketMatchDetail fixture in tests without hitting Supabase.
// (This file itself still isn't importable from this project's jest config,
// since fetchCricketMatchesForNRR below pulls in supabase — the three new
// algorithms this delegates to are tested directly from
// tournamentCricketMilestones.ts instead.)
export function computeTournamentCricketStats(
  cricketMatches: CricketMatchDetail[],
  tournamentMatches: EligibleMatch[]
): TournamentCricketStats {
  const tournamentMatchByCricketId = new Map(tournamentMatches.map((m) => [m.cricket_match_id, m as TournamentMatch]));

  const playerNames = new Set<string>();
  for (const cm of cricketMatches) {
    for (const n of cm.team_a_players) playerNames.add(n);
    for (const n of cm.team_b_players) playerNames.add(n);
  }

  // A player's team is whichever tournament team's roster their cricket
  // match's team_a_players/team_b_players array put them on — resolved via
  // the tournament match's own already-resolved team_a/team_b display name
  // (soloAwareTeamName/squad-linked), not the free-text cricket_matches
  // team name, so a squad-filled team's caption matches its listing card.
  const teamNameForPlayer = (name: string): string => {
    for (const cm of cricketMatches) {
      const tm = tournamentMatchByCricketId.get(cm.id);
      if (cm.team_a_players.includes(name)) return tm?.team_a?.name ?? cm.team_a_name;
      if (cm.team_b_players.includes(name)) return tm?.team_b?.name ?? cm.team_b_name;
    }
    return "";
  };

  const players: TournamentPlayerRow[] = Array.from(playerNames).map((name) => {
    const figures = computePlayerFigures(cricketMatches, name);
    const batting = aggregateBatting(figures);
    const bowling = aggregateBowling(figures);
    const fielding = aggregateFielding(figures);
    const { mostSixesInnings, mostFoursInnings, bestInningsEconomy } = singleInningsBests(figures);
    const { fastestFifty, fastestHundred } = fastestMilestonesForPlayer(cricketMatches, name);

    return {
      name,
      teamName: teamNameForPlayer(name),
      batting,
      bowling,
      fielding,
      mostSixesInnings,
      mostFoursInnings,
      bestInningsEconomy,
      fastestFifty,
      fastestHundred,
    };
  });

  const partnerships = tournamentPartnerships(cricketMatches, tournamentMatchByCricketId);

  return { players, partnerships };
}

// Network + compute — fetches every linked, completed cricket match's full
// ball-by-ball detail in one batch (same fetchCricketMatchesForNRR call
// useTournamentNRR already uses) and hands it to the pure computation above.
export async function fetchTournamentCricketStats(tournamentMatches: TournamentMatch[]): Promise<TournamentCricketStats> {
  const eligible = tournamentMatches.filter(isEligible);
  if (eligible.length === 0) return { players: [], partnerships: [] };
  const cricketMatchIds = eligible.map((m) => m.cricket_match_id);
  const cricketMatches = await fetchCricketMatchesForNRR(cricketMatchIds);
  return computeTournamentCricketStats(cricketMatches, eligible);
}
