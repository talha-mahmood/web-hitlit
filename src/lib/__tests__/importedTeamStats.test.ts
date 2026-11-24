jest.mock("../supabase", () => ({ supabase: {} }));

import { parseTeamStatsRows, mergeTeamOverview, emptyImportedTeamStats } from "../importedTeamStats";

// The "Team Statistics" sheet layout: group titles, "Statistic | Value"
// header rows, then one stat per row.
const SHEET: unknown[][] = [
  ["Team Statistics"],
  ["Summary of team performance and match results"],
  [],
  ["Team Results"],
  ["Statistic", "Value"],
  ["Matches", 92],
  ["Won", 64],
  ["Win %", "69.6%"],
  ["Lost", 28],
  ["Tie", 0],
  ["Draw", 0],
  ["NR", 0],
  ["Team Score"],
  ["Statistic", "Value"],
  ["Scored - High", 437],
  ["Scored - Low", 83],
  ["Conceded - High", 313],
  ["Conceded - Low", 82],
  ["Toss"],
  ["Statistic", "Value"],
  ["Toss Won", 41],
  ["Bat First", 29],
  ["Bowl First", 12],
  ["Result Insights"],
  ["Statistic", "Value"],
  ["Bat First - Matches", 54],
  ["Bat First - Won", 41],
  ["Bat First - Win %", "75.9%"],
  ["Bowl First - Matches", 38],
  ["Bowl First - Won", 23],
  ["Bowl First - Win %", "60.5%"],
];

describe("parseTeamStatsRows", () => {
  it("reads every field of the Team Statistics sheet", () => {
    const { stats, found } = parseTeamStatsRows(SHEET);
    expect(found).toHaveLength(20);
    expect(stats).toEqual({
      matches: 92,
      won: 64,
      winPercent: 69.6,
      lost: 28,
      tied: 0,
      draw: 0,
      noResult: 0,
      highScore: 437,
      lowScore: 83,
      highConceded: 313,
      lowConceded: 82,
      tossWon: 41,
      tossBatFirst: 29,
      tossBowlFirst: 12,
      batFirstMatches: 54,
      batFirstWon: 41,
      batFirstWinPercent: 75.9,
      bowlFirstMatches: 38,
      bowlFirstWon: 23,
      bowlFirstWinPercent: 60.5,
    });
  });

  it("reads values that aren't in the very next column", () => {
    const { stats } = parseTeamStatsRows([["", "Matches", "", 10], ["Won:", "", 7]]);
    expect(stats.matches).toBe(10);
    expect(stats.won).toBe(7);
    expect(stats.winPercent).toBe(70);
  });
});

describe("mergeTeamOverview", () => {
  const noApp = {
    matches: 0, won: 0, lost: 0, tied: 0, noResult: 0, winPercent: 0,
    highScore: 0, lowScore: 0, highConceded: 0, lowConceded: 0,
    tossWonCount: 0, battedFirstCount: 0, bowledFirstCount: 0,
    batFirstWinPercent: 0, bowlFirstWinPercent: 0,
  };

  it("shows the sheet exactly when the team has no scored matches", () => {
    const imported = parseTeamStatsRows(SHEET).stats;
    const merged = mergeTeamOverview(noApp, { matches: 0, won: 0 }, { matches: 0, won: 0 }, imported);
    expect(merged.matches).toBe(92);
    expect(merged.winPercent).toBe(69.6);
    expect(merged.batFirstWinPercent).toBe(75.9);
    expect(merged.lowScore).toBe(83);
  });

  it("adds the team's own matches on top", () => {
    const imported = { ...emptyImportedTeamStats(), matches: 10, won: 5, lost: 5, lowScore: 90, highScore: 200, batFirstMatches: 4, batFirstWon: 2 };
    const app = { ...noApp, matches: 2, won: 2, highScore: 250, lowScore: 120 };
    const merged = mergeTeamOverview(app, { matches: 2, won: 2 }, { matches: 0, won: 0 }, imported);
    expect(merged.matches).toBe(12);
    expect(merged.won).toBe(7);
    expect(merged.highScore).toBe(250);
    expect(merged.lowScore).toBe(90);
    expect(merged.batFirstWinPercent).toBeCloseTo((4 / 6) * 100);
  });
});
