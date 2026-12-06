// The two genuinely new raw-ball-scan algorithms behind the Tournament Hub's
// Statistics tab — split into their own dependency-free module (only
// `import type`, erased at compile time, no runtime import of anything that
// touches supabase) specifically so they stay unit-testable under this
// project's jest config, which is deliberately narrow and can't execute any
// module that transitively imports react-native/supabase (see jest.config.js).
// tournamentCricketStats.ts pulls these in alongside the supabase-backed
// playerCricketStats.ts helpers for the rest of the Statistics tab's data.
import type { CricketMatchDetail } from "./api/cricket";
import type { TournamentMatch } from "./api/tournamentMatches";
import type { MatchFigures } from "./playerCricketStats";

export type SingleInningsBests = { mostSixesInnings: number; mostFoursInnings: number; bestInningsEconomy: number | null };

// Single-innings bests — distinct from playerCricketStats.ts's
// aggregateBatting/aggregateBowling, which only ever SUM across every
// innings. Built from the same per-match MatchFigures[] those aggregates
// already consume, so this needs no new replay/raw-ball logic — just a
// max/min reduction over data computeMatchFigures already returns.
export function singleInningsBests(figures: MatchFigures[]): SingleInningsBests {
  const inningsWithBat = figures.filter((f) => f.batting !== null);
  const mostSixesInnings = inningsWithBat.length ? Math.max(...inningsWithBat.map((f) => f.batting!.sixes)) : 0;
  const mostFoursInnings = inningsWithBat.length ? Math.max(...inningsWithBat.map((f) => f.batting!.fours)) : 0;

  const bowlingInnings = figures.filter((f) => f.bowling !== null && f.bowling.legalBalls > 0);
  const bestInningsEconomy = bowlingInnings.length
    ? Math.min(...bowlingInnings.map((f) => (f.bowling!.runsConceded / f.bowling!.legalBalls) * 6))
    : null;

  return { mostSixesInnings, mostFoursInnings, bestInningsEconomy };
}

export type TournamentPartnershipRow = {
  matchId: string;
  teamName: string;
  batterA: string;
  runsA: number;
  ballsA: number;
  batterB: string;
  runsB: number;
  ballsB: number;
  totalRuns: number;
  totalBalls: number;
};

// Per-player fastest-50/fastest-100 — scans the raw ball log directly (same
// style as squadCricketStats.ts's squadPartnerships/bowlingConcededDistribution)
// since computeMatchFigures only keeps each innings' FINAL runs/balls, not a
// running per-ball total. Credits runs/balls faced using the exact same
// rules applyBall uses for a striker (wide: no run, no ball faced; bye/
// legbye: ball faced, no personal run; no-ball: personal run credited), so
// this can't silently disagree with how the live scorer/scorecard count a
// milestone.
export function fastestMilestonesForPlayer(
  matches: CricketMatchDetail[],
  name: string
): { fastestFifty: number | null; fastestHundred: number | null } {
  let fastestFifty: number | null = null;
  let fastestHundred: number | null = null;

  for (const match of matches) {
    for (const innings of match.cricket_innings) {
      const balls = [...innings.cricket_balls].sort((a, b) => a.seq - b.seq);
      let runs = 0;
      let ballsFaced = 0;
      let crossed50At: number | null = null;
      let crossed100At: number | null = null;

      for (const row of balls) {
        if (row.striker_name !== name) continue;
        if (row.extra_type !== "WIDE") ballsFaced += 1;
        const personalRuns = row.extra_type === "BYE" || row.extra_type === "LEGBYE" || row.extra_type === "WIDE" ? 0 : row.runs_batted;
        const before = runs;
        runs += personalRuns;
        if (before < 50 && runs >= 50 && crossed50At === null) crossed50At = ballsFaced;
        if (before < 100 && runs >= 100 && crossed100At === null) crossed100At = ballsFaced;
      }

      if (crossed50At !== null) fastestFifty = fastestFifty === null ? crossed50At : Math.min(fastestFifty, crossed50At);
      if (crossed100At !== null) fastestHundred = fastestHundred === null ? crossed100At : Math.min(fastestHundred, crossed100At);
    }
  }

  return { fastestFifty, fastestHundred };
}

// Every distinct partnership "stand" across every innings of every supplied
// match — squadCricketStats.ts's squadPartnerships algorithm verbatim, minus
// its single-team filter (that version only walks the innings of one named
// team; this walks both innings of every match, since a tournament-wide
// leaderboard needs every stand, not just one team's), plus a resolved
// `teamName` per row using the tournament match's own already-resolved team
// display name (soloAwareTeamName/squad-linked name) rather than the free-
// text cricket_matches.team_a_name/team_b_name.
export function tournamentPartnerships(
  matches: CricketMatchDetail[],
  tournamentMatchByCricketId: Map<string, TournamentMatch>,
  limit = 10
): TournamentPartnershipRow[] {
  const rows: TournamentPartnershipRow[] = [];

  for (const match of matches) {
    const tm = tournamentMatchByCricketId.get(match.id);

    for (const innings of match.cricket_innings) {
      const teamName =
        (innings.batting_team === "A" ? tm?.team_a?.name : tm?.team_b?.name) ??
        (innings.batting_team === "A" ? match.team_a_name : match.team_b_name);
      const balls = [...innings.cricket_balls].sort((a, b) => a.seq - b.seq);

      const entryOrder = new Map<string, number>();
      let order = 0;
      const noteEntry = (name: string | null) => {
        if (name && !entryOrder.has(name)) entryOrder.set(name, order++);
      };

      let currentPairKey: string | null = null;
      let currentPair: [string, string] | null = null;
      let runsTotal = 0;
      let ballsTotal = 0;
      let perRuns: Record<string, number> = {};
      let perBalls: Record<string, number> = {};

      const finalize = () => {
        if (!currentPair) return;
        const [p1, p2] = currentPair;
        const first = (entryOrder.get(p1) ?? 0) <= (entryOrder.get(p2) ?? 0) ? p1 : p2;
        const second = first === p1 ? p2 : p1;
        rows.push({
          matchId: match.id,
          teamName,
          batterA: first,
          runsA: perRuns[first] ?? 0,
          ballsA: perBalls[first] ?? 0,
          batterB: second,
          runsB: perRuns[second] ?? 0,
          ballsB: perBalls[second] ?? 0,
          totalRuns: runsTotal,
          totalBalls: ballsTotal,
        });
      };

      for (const ball of balls) {
        if (ball.extra_type === "PENALTY") continue;
        noteEntry(ball.striker_name);
        noteEntry(ball.non_striker_name);
        if (!ball.non_striker_name) {
          // Last Man Stand — no partner at the other end, nothing to track.
          if (currentPair) finalize();
          currentPair = null;
          currentPairKey = null;
          continue;
        }
        const pairKey = [ball.striker_name, ball.non_striker_name].sort().join("|");
        if (pairKey !== currentPairKey) {
          if (currentPair) finalize();
          currentPairKey = pairKey;
          currentPair = [ball.striker_name, ball.non_striker_name];
          runsTotal = 0;
          ballsTotal = 0;
          perRuns = {};
          perBalls = {};
        }
        runsTotal += ball.runs_batted + ball.extra_runs;
        const personalCredit = ball.extra_type === "WIDE" || ball.extra_type === "BYE" || ball.extra_type === "LEGBYE" ? 0 : ball.runs_batted;
        perRuns[ball.striker_name] = (perRuns[ball.striker_name] ?? 0) + personalCredit;
        if (ball.extra_type !== "WIDE") {
          perBalls[ball.striker_name] = (perBalls[ball.striker_name] ?? 0) + 1;
        }
        if (ball.extra_type !== "WIDE" && ball.extra_type !== "NOBALL") ballsTotal += 1;
      }
      if (currentPair) finalize();
    }
  }

  return rows
    .filter((r) => r.totalRuns > 0)
    .sort((a, b) => b.totalRuns - a.totalRuns)
    .slice(0, limit);
}
