import { replayBadmintonMatch, badmintonRuleSetFor, type BadmintonMatchConfig, type RallyEvent, type Team } from "../badmintonScoring";

const cfg = (pointsToWin: number, gamesToWin = 2): BadmintonMatchConfig => ({
  playMode: "SINGLES",
  firstServingTeam: "A",
  teamAServerIndex: 0,
  teamBServerIndex: 0,
  pointsToWin,
  gamesToWin,
});

// Rallies from a list of winners.
function rallies(winners: Team[]): RallyEvent[] {
  return winners.map((winner, i) => ({ seq: i + 1, winner }));
}
// Alternate points up to a tie, e.g. tieAt(14) → 14-14.
function tieAt(n: number): Team[] {
  const out: Team[] = [];
  for (let i = 0; i < n; i++) out.push("A", "B");
  return out;
}
const times = (t: Team, n: number): Team[] => Array.from({ length: n }, () => t);

describe("badminton rule set selection", () => {
  it("uses BWF 3x15 only for 15 points", () => {
    expect(badmintonRuleSetFor(15)).toBe("BWF_3X15");
    expect(badmintonRuleSetFor(21)).toBe("STANDARD");
    expect(badmintonRuleSetFor(11)).toBe("STANDARD");
    expect(badmintonRuleSetFor(9)).toBe("STANDARD");
    expect(badmintonRuleSetFor(25)).toBe("STANDARD");
  });
});

describe("BWF 3x15 (15 points)", () => {
  it("wins a game at 15 with a lead of 2+", () => {
    const s = replayBadmintonMatch(rallies(times("A", 15)), cfg(15));
    expect(s.games[0]).toEqual({ scoreA: 15, scoreB: 0, winner: "A" });
  });

  it("needs a 2-point lead from 14-14", () => {
    const s = replayBadmintonMatch(rallies([...tieAt(14), "A"]), cfg(15));
    expect(s.games[0].winner).toBeNull();
    expect(s.games[0].scoreA).toBe(15);
    const s2 = replayBadmintonMatch(rallies([...tieAt(14), "A", "A"]), cfg(15));
    expect(s2.games[0]).toEqual({ scoreA: 16, scoreB: 14, winner: "A" });
  });

  it("at 20-20 the next point wins, max 21", () => {
    const at20 = replayBadmintonMatch(rallies(tieAt(20)), cfg(15));
    expect(at20.games[0].winner).toBeNull();
    // Both sides are on game point at 20-20.
    expect(at20.indicator).toBe("GAME_POINT");
    const s = replayBadmintonMatch(rallies([...tieAt(20), "B"]), cfg(15));
    expect(s.games[0]).toEqual({ scoreA: 20, scoreB: 21, winner: "B" });
  });

  it("game point at 14-x and match point in the deciding game", () => {
    const gp = replayBadmintonMatch(rallies(times("A", 14)), cfg(15));
    expect(gp.indicator).toBe("GAME_POINT");
    expect(gp.indicatorFor).toBe("A");
    // A wins game 1, B wins game 2, A leads 14-0 in game 3 → match point.
    const mp = replayBadmintonMatch(rallies([...times("A", 15), ...times("B", 15), ...times("A", 14)]), cfg(15));
    expect(mp.indicator).toBe("MATCH_POINT");
    expect(mp.indicatorFor).toBe("A");
  });

  it("interval at 8, change ends at 8 only in the deciding game", () => {
    const g1 = replayBadmintonMatch(rallies(times("A", 8)), cfg(15));
    expect(g1.intervalNotice).toBe("INTERVAL");
    const g1next = replayBadmintonMatch(rallies([...times("A", 8), "B"]), cfg(15));
    expect(g1next.intervalNotice).toBeNull();
    const g3 = replayBadmintonMatch(rallies([...times("A", 15), ...times("B", 15), ...times("B", 8)]), cfg(15));
    expect(g3.intervalNotice).toBe("INTERVAL_CHANGE_ENDS");
  });

  it("finishes the match after two games", () => {
    const s = replayBadmintonMatch(rallies([...times("A", 15), ...times("A", 15)]), cfg(15));
    expect(s.isComplete).toBe(true);
    expect(s.winner).toBe("A");
  });
});

describe("existing rules stay unchanged", () => {
  it("21 points: deuce continues past 21 up to the 30 cap", () => {
    const s = replayBadmintonMatch(rallies([...tieAt(21), "A"]), cfg(21));
    expect(s.games[0].winner).toBeNull();
    const capped = replayBadmintonMatch(rallies([...tieAt(29), "A"]), cfg(21));
    expect(capped.games[0]).toEqual({ scoreA: 30, scoreB: 29, winner: "A" });
    expect(capped.intervalNotice).toBeNull();
    expect(capped.ruleSet).toBe("STANDARD");
  });

  it("11 points: capped at 20", () => {
    const s = replayBadmintonMatch(rallies([...tieAt(19), "B"]), cfg(11));
    expect(s.games[0]).toEqual({ scoreA: 19, scoreB: 20, winner: "B" });
    const noInterval = replayBadmintonMatch(rallies(times("A", 8)), cfg(11));
    expect(noInterval.intervalNotice).toBeNull();
  });

  it("custom target keeps target + 9 cap", () => {
    const s = replayBadmintonMatch(rallies([...tieAt(16), "A"]), cfg(17));
    expect(s.games[0].winner).toBeNull();
    const capped = replayBadmintonMatch(rallies([...tieAt(25), "A"]), cfg(17));
    expect(capped.games[0]).toEqual({ scoreA: 26, scoreB: 25, winner: "A" });
  });
});
