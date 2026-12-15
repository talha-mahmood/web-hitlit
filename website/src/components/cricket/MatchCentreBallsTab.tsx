import { colors } from "@app/constants/theme";
import { ballRowToEvent, type CricketMatchDetail } from "@app/lib/api/cricket";
import { describeBallCommentary } from "@app/lib/cricketCommentary";
import { formatOvers, groupBallsByOver, replayInnings, type BallEvent, type InningsState } from "@app/lib/cricketScoring";
import { ballLabel, inningsLabel, type ScorecardInningsEntry } from "./CricketTabs";

// Port of MatchCentreBallsTab (live and completed): the picked innings'
// deliveries, newest first, in over notation (2.6 = 6th ball of the 3rd
// over), with an end-of-over card on top of every finished over.
const isLegal = (b: BallEvent) => b.extraType !== "WIDE" && b.extraType !== "NOBALL" && b.extraType !== "PENALTY";

function InningsSwitch({ options, selected, onSelect }: { options: number[]; selected: number; onSelect: (n: number) => void }) {
  return (
    <div className="no-scrollbar mb-[18px] flex overflow-x-auto">
      <div role="tablist" className="mx-auto flex shrink-0 overflow-hidden rounded-full border-[1.5px] border-border bg-surface">
        {options.map((n, i) => {
          const on = n === selected;
          return (
            <button
              key={n}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onSelect(n)}
              className={`font-sans-only whitespace-nowrap px-[22px] py-[9px] text-[15px] font-bold transition ${on ? "bg-brand text-obsidian" : `text-muted hover:text-ink ${i > 0 ? "border-l-[1.5px] border-border" : ""}`}`}
            >
              {inningsLabel(n)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function BallRow({ ball, label }: { ball: BallEvent; label: string }) {
  const text = ballLabel(ball);
  const boundary = !ball.isWicket && !ball.extraType && (ball.runsBatted === 4 || ball.runsBatted === 6);
  return (
    <div className="flex items-start gap-3.5 py-3">
      <span className="mt-[9px] w-[34px] shrink-0 text-[15px] font-semibold text-ink">{label}</span>
      <span
        className="font-sans-only flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-center font-bold leading-tight"
        style={{
          fontSize: text.length > 2 ? 11 : 15,
          border: ball.isWicket || boundary ? undefined : `1.5px solid ${colors.primary}`,
          backgroundColor: ball.isWicket ? colors.danger : boundary ? colors.primary : colors.surface,
          color: ball.isWicket ? "#FFFFFF" : boundary ? colors.onPrimary : colors.primaryDark,
        }}
      >
        {text}
      </span>
      <div className="min-w-0 flex-1 pt-px">
        <p className="text-[15px] font-medium text-ink">
          {ball.bowlerName} to {ball.strikerName}
        </p>
        <p className="mt-1 text-sm text-muted">{describeBallCommentary(ball)}</p>
      </div>
    </div>
  );
}

// End-of-over card: the over's deliveries, the two batters and the bowler at
// the end of it, then overs, runs in the over and the score.
function OverSummaryCard({ balls, state, bowlerName, oversDone, runsInOver }: { balls: BallEvent[]; state: InningsState; bowlerName: string; oversDone: number; runsInOver: number }) {
  const batters = [state.striker, state.nonStriker].filter((n): n is string => !!n);
  const bowler = state.bowlingStats[bowlerName];
  return (
    <div className="my-3 rounded-[18px] border border-border bg-surface-raised px-3.5 py-3">
      <div className="flex flex-wrap gap-2">
        {balls.map((b, i) => {
          const t = ballLabel(b);
          return (
            <span
              key={i}
              className="font-sans-only flex h-[30px] w-[30px] items-center justify-center rounded-full text-center font-bold text-white"
              style={{ backgroundColor: b.isWicket ? colors.danger : colors.muted, fontSize: t.length > 2 ? 8 : 13, lineHeight: t.length > 2 ? "9px" : "16px" }}
            >
              {t}
            </span>
          );
        })}
      </div>
      <div className="my-2.5 h-px bg-border" />
      <div className="flex gap-3.5 text-[15px] font-medium text-ink">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {batters.map((name) => {
            const s = state.battingStats[name];
            return (
              <p key={name} className="flex justify-between gap-2">
                <span className="min-w-0 truncate">{name}</span>
                <span className="shrink-0">{s ? `${s.runs}(${s.balls})` : "0(0)"}</span>
              </p>
            );
          })}
        </div>
        <div className="flex min-w-0 flex-[0.85] flex-col gap-1.5">
          <p className="truncate">{bowlerName}</p>
          {bowler && (
            <p>
              {formatOvers(bowler.legalBalls)} - {bowler.maidens} - {bowler.runsConceded} - {bowler.wickets}
            </p>
          )}
        </div>
      </div>
      <div className="my-2.5 h-px bg-border" />
      <div className="flex justify-between text-[15px] font-bold text-primary-dark">
        <span>Overs {oversDone}</span>
        <span>Runs {runsInOver}</span>
        <span>
          Score {state.runs}-{state.wickets}
        </span>
      </div>
    </div>
  );
}

export default function MatchCentreBallsTab({ match, innings, selectedInningsNumber, onSelectInnings }: { match: CricketMatchDetail; innings: ScorecardInningsEntry[]; selectedInningsNumber: number; onSelectInnings: (n: number) => void }) {
  if (innings.length === 0) return <p className="mt-10 text-center text-sm text-muted">No balls bowled yet.</p>;
  const selected = innings.find((si) => si.inn.innings_number === selectedInningsNumber) ?? innings[innings.length - 1];
  const team = selected.inn.batting_team as "A" | "B";
  const rosterSize = (team === "A" ? match.team_a_players : match.team_b_players).length;
  // Penalty runs count once, on a side's first innings.
  const startingRuns = selected.inn.innings_number > 2 ? 0 : team === "A" ? match.team_a_penalty_runs : match.team_b_penalty_runs;
  const chronBalls = [...selected.inn.cricket_balls].sort((a, b) => a.seq - b.seq).map(ballRowToEvent);

  let consumed = 0;
  const groups = groupBallsByOver(chronBalls).map((over, overIdx) => {
    consumed += over.length;
    const complete = over.filter(isLegal).length === 6;
    const state = complete
      ? replayInnings(chronBalls.slice(0, consumed), team, match.overs_limit, rosterSize, chronBalls[0].strikerName, chronBalls[0].nonStrikerName ?? "", startingRuns, match.last_man_stand, match.wickets_limit ?? null)
      : null;
    // A wide or no-ball carries the number of the legal ball that follows it.
    let legal = 0;
    const labeled = over.map((ball) => {
      const label = `${overIdx}.${Math.min(legal + 1, 6)}`;
      if (isLegal(ball)) legal += 1;
      return { ball, label };
    });
    return { overIdx, labeled, state, bowlerName: over[over.length - 1].bowlerName, runsInOver: over.reduce((s, b) => s + b.runsBatted + b.extraRuns, 0) };
  });

  return (
    <div className="lg:max-w-3xl">
      <InningsSwitch options={innings.map((si) => si.inn.innings_number)} selected={selected.inn.innings_number} onSelect={onSelectInnings} />
      {[...groups].reverse().map((g) => (
        <div key={g.overIdx}>
          {g.state && <OverSummaryCard balls={g.labeled.map((x) => x.ball)} state={g.state} bowlerName={g.bowlerName} oversDone={g.overIdx + 1} runsInOver={g.runsInOver} />}
          {[...g.labeled].reverse().map(({ ball, label }, i) => (
            <BallRow key={`${g.overIdx}-${i}`} ball={ball} label={label} />
          ))}
        </div>
      ))}
    </div>
  );
}
