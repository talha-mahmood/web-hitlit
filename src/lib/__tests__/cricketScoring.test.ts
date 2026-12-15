import { createInitialInningsState, applyBall, matchResultSummary, type BallEvent } from "../cricketScoring";

function ball(overrides: Partial<BallEvent> & { seq: number }): BallEvent {
  return {
    strikerName: "P1",
    nonStrikerName: "P2",
    bowlerName: "B1",
    runsBatted: 1,
    extraType: null,
    extraRuns: 0,
    isWicket: false,
    wicketType: null,
    dismissedName: null,
    fielderName: null,
    ...overrides,
  };
}

describe("Last Man Stand", () => {
  it("ends the innings at totalPlayers-1 wickets when off (standard rule)", () => {
    // 3-player team: the innings is over once 2 wickets have fallen.
    let state = createInitialInningsState("A", 5, 3, "P1", "P2");
    state = applyBall(state, ball({ seq: 1, isWicket: true, wicketType: "BOWLED", dismissedName: "P1", strikerName: "P1" }));
    state = applyBall(
      state,
      ball({ seq: 2, isWicket: true, wicketType: "BOWLED", dismissedName: "P3", strikerName: "P3", nonStrikerName: "P2" })
    );
    expect(state.wickets).toBe(2);
    expect(state.isComplete).toBe(true);
  });

  it("lets the lone survivor keep batting with a null non-striker when on", () => {
    // Same 3-player team, but Last Man Stand is on — after 2 wickets the
    // third player keeps batting alone instead of the innings ending.
    let state = createInitialInningsState("A", 5, 3, "P1", "P2", 0, true);
    state = applyBall(state, ball({ seq: 1, isWicket: true, wicketType: "BOWLED", dismissedName: "P1", strikerName: "P1" }));
    // P3 comes in for P1; P2 is still the other end for now.
    state = applyBall(state, ball({ seq: 2, strikerName: "P3", nonStrikerName: "P2", runsBatted: 1 }));
    state = applyBall(
      state,
      ball({
        seq: 3,
        isWicket: true,
        wicketType: "RUN_OUT",
        dismissedName: "P2",
        strikerName: "P3",
        nonStrikerName: "P2",
        runsBatted: 0,
      })
    );
    expect(state.wickets).toBe(2);
    expect(state.isComplete).toBe(false);
    expect(state.striker).toBe("P3");
    expect(state.nonStriker).toBeNull();

    // P3 keeps facing deliveries alone — a null non-striker doesn't crash
    // strike rotation or batsman tracking.
    state = applyBall(state, ball({ seq: 4, strikerName: "P3", nonStrikerName: null, runsBatted: 4 }));
    expect(state.battingStats["P3"].runs).toBe(5);
    expect(state.isComplete).toBe(false);

    // The innings only ends once the last man is out too (wickets reaches
    // totalPlayers, not totalPlayers-1).
    state = applyBall(
      state,
      ball({ seq: 5, isWicket: true, wicketType: "BOWLED", dismissedName: "P3", strikerName: "P3", nonStrikerName: null })
    );
    expect(state.wickets).toBe(3);
    expect(state.isComplete).toBe(true);
  });

  it("2-player side: when the striker is out, the survivor takes strike and bats on alone", () => {
    let state = createInitialInningsState("A", 5, 2, "P1", "P2", 0, true);
    state = applyBall(state, ball({ seq: 1, isWicket: true, wicketType: "BOWLED", dismissedName: "P1", strikerName: "P1", runsBatted: 0 }));
    // Not "innings complete" — P2 moves onto strike with no one at the other end.
    expect(state.wickets).toBe(1);
    expect(state.isComplete).toBe(false);
    expect(state.striker).toBe("P2");
    expect(state.nonStriker).toBeNull();

    state = applyBall(state, ball({ seq: 2, strikerName: "P2", nonStrikerName: null, runsBatted: 2 }));
    expect(state.battingStats["P2"].runs).toBe(2);
    expect(state.isComplete).toBe(false);

    state = applyBall(state, ball({ seq: 3, isWicket: true, wicketType: "BOWLED", dismissedName: "P2", strikerName: "P2", nonStrikerName: null, runsBatted: 0 }));
    expect(state.wickets).toBe(2);
    expect(state.isComplete).toBe(true);
  });

  it("2-player side with Last Man Stand off: innings ends after the first wicket", () => {
    let state = createInitialInningsState("A", 5, 2, "P1", "P2");
    state = applyBall(state, ball({ seq: 1, isWicket: true, wicketType: "BOWLED", dismissedName: "P1", strikerName: "P1", runsBatted: 0 }));
    expect(state.isComplete).toBe(true);
  });

  it("matchResultSummary counts wickets in hand correctly under Last Man Stand", () => {
    const firstInnings = applyBall(createInitialInningsState("A", 5, 3, "X1", "X2"), ball({ seq: 1, runsBatted: 5 }));
    let secondInnings = createInitialInningsState("B", 5, 3, "P1", "P2", 0, true);
    secondInnings = applyBall(secondInnings, ball({ seq: 1, runsBatted: 6 }));
    // Chasing team wins having lost 2 wickets (the last man still in) — 1
    // wicket in hand, not 0 as the pre-Last-Man-Stand formula would give.
    secondInnings.wickets = 2;
    expect(matchResultSummary("A", "B", firstInnings, secondInnings)).toBe("B won by 1 wicket");
  });
});

describe("Bonus (penalty) runs", () => {
  it("keeps the selected bowler when bonus runs come before the first ball", () => {
    let state = createInitialInningsState("A", 5, 11, "P1", "P2");
    expect(state.currentBowler).toBeNull();
    state = applyBall(state, ball({ seq: 1, extraType: "PENALTY", runsBatted: 0, extraRuns: 4 }));
    expect(state.runs).toBe(4);
    expect(state.extras.penalty).toBe(4);
    expect(state.currentBowler).toBe("B1");
    // Still not a delivery: no balls, no bowler stats.
    expect(state.legalBalls).toBe(0);
    expect(state.bowlingStats.B1).toBeUndefined();
    // A second bonus keeps the same bowler; the next real ball works normally.
    state = applyBall(state, ball({ seq: 2, extraType: "PENALTY", runsBatted: 0, extraRuns: 2 }));
    expect(state.currentBowler).toBe("B1");
    state = applyBall(state, ball({ seq: 3, runsBatted: 1 }));
    expect(state.runs).toBe(7);
    expect(state.legalBalls).toBe(1);
  });

  it("keeps the next over's bowler when bonus runs come right after an over", () => {
    let state = createInitialInningsState("A", 5, 11, "P1", "P2");
    for (let i = 1; i <= 6; i++) state = applyBall(state, ball({ seq: i, runsBatted: 0 }));
    expect(state.currentBowler).toBeNull();
    state = applyBall(state, ball({ seq: 7, extraType: "PENALTY", runsBatted: 0, extraRuns: 5, bowlerName: "B2" }));
    expect(state.currentBowler).toBe("B2");
    expect(state.previousOverBowler).toBe("B1");
  });

  it("does not replace a bowler who is already bowling", () => {
    let state = createInitialInningsState("A", 5, 11, "P1", "P2");
    state = applyBall(state, ball({ seq: 1, runsBatted: 1 }));
    state = applyBall(state, ball({ seq: 2, extraType: "PENALTY", runsBatted: 0, extraRuns: 5, bowlerName: "B9" }));
    expect(state.currentBowler).toBe("B1");
  });
});

describe("Total Wickets (wicketsLimit)", () => {
  const { replayInnings: replay, wicketsRemaining: remaining } = jest.requireActual("../cricketScoring") as typeof import("../cricketScoring");
  const wicketBall = (seq: number, out: string, striker: string, nonStriker: string) => ({
    seq,
    strikerName: striker,
    nonStrikerName: nonStriker,
    bowlerName: "Bowler",
    runsBatted: 0,
    extraType: null,
    extraRuns: 0,
    isWicket: true,
    wicketType: "BOWLED" as const,
    dismissedName: out,
    fielderName: null,
  });

  it("ends the innings once the custom wickets limit falls", () => {
    const balls = [wicketBall(1, "A", "A", "B"), wicketBall(2, "C", "C", "B")];
    const noLimit = replay(balls as never, "A", 10, 11, "A", "B", 0, false, null);
    expect(noLimit.isComplete).toBe(false);
    const limited = replay(balls as never, "A", 10, 11, "A", "B", 0, false, 2);
    expect(limited.isComplete).toBe(true);
    expect(remaining(limited)).toBe(0);
  });

  it("caps wickets in hand by the limit", () => {
    const st = replay([wicketBall(1, "A", "A", "B")] as never, "A", 10, 11, "A", "B", 0, false, 5);
    expect(remaining(st)).toBe(4);
    const natural = replay([wicketBall(1, "A", "A", "B")] as never, "A", 10, 11, "A", "B", 0, false, null);
    expect(remaining(natural)).toBe(9);
  });
});
