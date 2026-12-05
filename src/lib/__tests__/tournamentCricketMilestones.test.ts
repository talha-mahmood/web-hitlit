// Exercises the three new pure algorithms behind the Tournament Hub's
// Statistics tab, via tournamentCricketMilestones.ts directly — that module
// has zero runtime imports (only `import type`, erased at compile time), so
// it's testable under this project's deliberately narrow jest config, unlike
// tournamentCricketStats.ts itself (which pulls in supabase via
// fetchCricketMatchesForNRR, same as every other fetch-plus-compute cricket
// stats module in this codebase — see jest.config.js's own header comment).
import { fastestMilestonesForPlayer, singleInningsBests, tournamentPartnerships } from "../tournamentCricketMilestones";
import type { CricketMatchDetail, CricketBallRow, CricketInnings } from "../api/cricket";
import type { TournamentMatch } from "../api/tournamentMatches";
import type { MatchFigures } from "../playerCricketStats";

function makeBallRow(overrides: Partial<CricketBallRow> = {}): CricketBallRow {
  return {
    id: `ball-${overrides.seq ?? 0}`,
    innings_id: "innings-a",
    seq: 0,
    striker_name: "Alice",
    non_striker_name: "Bob",
    bowler_name: "Charlie",
    runs_batted: 0,
    extra_type: null,
    extra_runs: 0,
    is_wicket: false,
    wicket_type: null,
    dismissed_name: null,
    fielder_name: null,
    fielder2_name: null,
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  } as CricketBallRow;
}

// 13 legal fours (4 runs each) for Alice crosses 50 on the 13th ball
// (4*12=48, then +4=52) — fastestFifty should read 13. Two more balls (a
// six, then a single) push the innings on without affecting that
// already-recorded crossing.
function buildInnings(): CricketInnings & { cricket_balls: CricketBallRow[] } {
  const balls: CricketBallRow[] = [];
  for (let i = 1; i <= 13; i++) {
    balls.push(makeBallRow({ seq: i, runs_batted: 4 }));
  }
  balls.push(makeBallRow({ seq: 14, runs_batted: 6 }));
  balls.push(makeBallRow({ seq: 15, runs_batted: 1 }));
  return {
    id: "innings-a",
    match_id: "match-1",
    innings_number: 1,
    batting_team: "A",
    created_at: "2026-01-01T00:00:00Z",
    cricket_balls: balls,
  } as unknown as CricketInnings & { cricket_balls: CricketBallRow[] };
}

function buildCricketMatch(): CricketMatchDetail {
  return {
    id: "cricket-1",
    team_a_name: "Alpha",
    team_b_name: "Beta",
    team_a_players: ["Alice", "Bob"],
    team_b_players: ["Dave"],
    status: "COMPLETED",
    format: "T20",
    overs_limit: 20,
    last_man_stand: false,
    result_summary: "Alpha won by 50 runs",
    completed_at: "2026-01-01T01:00:00Z",
    created_at: "2026-01-01T00:00:00Z",
    toss_winner: "Alpha",
    cricket_innings: [buildInnings()],
  } as unknown as CricketMatchDetail;
}

function buildTournamentMatchByCricketId(): Map<string, TournamentMatch> {
  const tm = {
    id: "tm-1",
    game_id: "game-1",
    status: "COMPLETED",
    cricket_match_id: "cricket-1",
    team_a_id: "team-a",
    team_b_id: "team-b",
    team_a: { id: "team-a", name: "Alpha", squad: null },
    team_b: { id: "team-b", name: "Beta", squad: null },
    winner_team: { id: "team-a", name: "Alpha", squad: null },
  } as unknown as TournamentMatch;
  return new Map([["cricket-1", tm]]);
}

describe("fastestMilestonesForPlayer", () => {
  it("finds the fastest fifty (balls faced to first cross 50 runs)", () => {
    const { fastestFifty, fastestHundred } = fastestMilestonesForPlayer([buildCricketMatch()], "Alice");
    expect(fastestFifty).toBe(13);
    expect(fastestHundred).toBeNull();
  });

  it("returns null for a player who never batted", () => {
    const { fastestFifty, fastestHundred } = fastestMilestonesForPlayer([buildCricketMatch()], "Dave");
    expect(fastestFifty).toBeNull();
    expect(fastestHundred).toBeNull();
  });
});

describe("singleInningsBests", () => {
  it("tracks the single-innings six/four bests, distinct from aggregate totals", () => {
    const figures: MatchFigures[] = [
      {
        matchId: "m1",
        date: "2026-01-01",
        format: "T20",
        myTeamName: "Alpha",
        opponentTeamName: "Beta",
        won: true,
        batting: { runs: 59, balls: 15, fours: 13, sixes: 1, isOut: false, position: 1 },
        bowling: null,
        fielding: { catches: 0, stumpings: 0, runouts: 0 },
      },
      {
        matchId: "m2",
        date: "2026-01-02",
        format: "T20",
        myTeamName: "Alpha",
        opponentTeamName: "Gamma",
        won: true,
        batting: { runs: 20, balls: 10, fours: 2, sixes: 3, isOut: true, position: 1 },
        bowling: { legalBalls: 24, runsConceded: 24, wickets: 1, maidens: 0, dots: 10 },
        fielding: { catches: 0, stumpings: 0, runouts: 0 },
      },
    ];
    const result = singleInningsBests(figures);
    expect(result.mostSixesInnings).toBe(3); // max across innings, not the sum (4)
    expect(result.mostFoursInnings).toBe(13);
    expect(result.bestInningsEconomy).toBe(6); // 24 runs / 24 legal balls * 6
  });

  it("returns null economy for a player who never bowled", () => {
    const result = singleInningsBests([
      {
        matchId: "m1",
        date: "2026-01-01",
        format: "T20",
        myTeamName: "Alpha",
        opponentTeamName: "Beta",
        won: null,
        batting: null,
        bowling: null,
        fielding: { catches: 0, stumpings: 0, runouts: 0 },
      },
    ]);
    expect(result.bestInningsEconomy).toBeNull();
    expect(result.mostSixesInnings).toBe(0);
    expect(result.mostFoursInnings).toBe(0);
  });
});

describe("tournamentPartnerships", () => {
  it("builds the tournament-wide partnership for a not-out pair, with the resolved team name", () => {
    const rows = tournamentPartnerships([buildCricketMatch()], buildTournamentMatchByCricketId());
    expect(rows).toHaveLength(1);
    const stand = rows[0];
    expect(stand.teamName).toBe("Alpha");
    expect([stand.batterA, stand.batterB].sort()).toEqual(["Alice", "Bob"]);
    expect(stand.totalRuns).toBe(13 * 4 + 6 + 1);
    expect(stand.totalBalls).toBe(15);
  });

  it("returns nothing when no stand scored any runs", () => {
    expect(tournamentPartnerships([], new Map())).toEqual([]);
  });
});
