import { View, Text, Pressable, ScrollView } from "react-native";
import { colors } from "../constants/theme";
import { SunsetBackdrop } from "./GradientFill";
import { ballRowToEvent, type CricketMatchDetail, type CricketInnings, type CricketBallRow } from "../lib/api/cricket";
import { replayInnings, formatOvers, groupBallsByOver, type BallEvent, type InningsState } from "../lib/cricketScoring";
import { describeBallCommentary } from "../lib/cricketCommentary";

// Short label for one delivery — the usual Wd/Nb/B/Lb/P shorthand for
// extras, the plain runs scored, or "W" for a wicket. A run out can land on
// an extra too — that keeps the extra's shorthand with " W" appended rather
// than collapsing to a bare "W". Shared by Live Scoring's current-over strip
// and the Balls tab below.
export function ballLabel(b: BallEvent): string {
  const extraLabel =
    b.extraType === "WIDE"
      ? `Wd${b.extraRuns > 1 ? "+" + (b.extraRuns - 1) : ""}`
      : b.extraType === "NOBALL"
        ? `Nb${b.runsBatted > 0 ? "+" + b.runsBatted : ""}`
        : b.extraType === "BYE"
          ? `B${b.extraRuns}`
          : b.extraType === "LEGBYE"
            ? `Lb${b.extraRuns}`
            : b.extraType === "PENALTY"
              ? `P${b.extraRuns >= 0 ? "+" : ""}${b.extraRuns}`
              : null;
  if (b.isWicket) return extraLabel ? `${extraLabel} W` : "W";
  return extraLabel ?? String(b.runsBatted);
}

export type BallsTabInnings = {
  inn: CricketInnings & { cricket_balls: CricketBallRow[] };
  teamName: string;
  state: InningsState;
};

const INNINGS_ORDINAL = ["1st", "2nd", "3rd", "4th"];
const isLegal = (b: BallEvent) => b.extraType !== "WIDE" && b.extraType !== "NOBALL" && b.extraType !== "PENALTY";

// 1st Innings / 2nd Innings switch — a centered outlined pill, the picked
// side filled.
function InningsSwitch({
  options,
  selected,
  onSelect,
}: {
  options: number[];
  selected: number;
  onSelect: (n: number) => void;
}) {
  return (
    <View className="items-center" style={{ marginBottom: 18 }}>
      <View className="flex-row rounded-full overflow-hidden" style={{ borderWidth: 1.5, borderColor: colors.border }}>
        {options.map((n, i) => {
          const on = n === selected;
          return (
            <Pressable
              key={n}
              onPress={() => onSelect(n)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              className="items-center justify-center"
              style={{
                paddingHorizontal: 22,
                paddingVertical: 9,
                backgroundColor: on ? colors.primary : colors.surface,
                borderLeftWidth: i > 0 && !on ? 1.5 : 0,
                borderLeftColor: colors.border,
              }}
            >
              {on ? <SunsetBackdrop radius={0} /> : null}
              <Text className="font-bold" style={{ fontSize: 15, color: on ? colors.onPrimary : colors.muted }}>
                {INNINGS_ORDINAL[n - 1] ?? `${n}th`} Innings
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// One delivery: "2.6", its outcome in a circle, "Bowler to Batter" and the
// commentary line.
function BallRow({ ball, label }: { ball: BallEvent; label: string }) {
  const text = ballLabel(ball);
  const boundary = !ball.isWicket && !ball.extraType && (ball.runsBatted === 4 || ball.runsBatted === 6);
  const filled = ball.isWicket || boundary;
  return (
    <View className="flex-row items-start" style={{ paddingVertical: 12, gap: 14 }}>
      <Text className="font-semibold" style={{ width: 34, fontSize: 15, color: colors.ink, marginTop: 9 }}>
        {label}
      </Text>
      <View
        className="items-center justify-center rounded-full"
        style={{
          width: 40,
          height: 40,
          borderWidth: filled ? 0 : 1.5,
          borderColor: colors.primary,
          backgroundColor: ball.isWicket ? colors.danger : boundary ? colors.primary : colors.surface,
        }}
      >
        <Text
          className="font-bold text-center"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ fontSize: text.length > 2 ? 11 : 15, color: ball.isWicket ? "#FFFFFF" : boundary ? colors.onPrimary : colors.primaryDark, paddingHorizontal: 2 }}
        >
          {text}
        </Text>
      </View>
      <View className="flex-1" style={{ paddingTop: 1 }}>
        <Text className="font-medium" style={{ fontSize: 15, color: colors.ink }}>
          {ball.bowlerName} to {ball.strikerName}
        </Text>
        <Text style={{ fontSize: 14, color: colors.muted, marginTop: 4 }}>{describeBallCommentary(ball)}</Text>
      </View>
    </View>
  );
}

// End-of-over card: that over's deliveries, the two batters and the bowler
// at the end of it, then Overs / Runs (in the over) / Score.
function OverSummaryCard({
  balls,
  state,
  bowlerName,
  oversDone,
  runsInOver,
}: {
  balls: BallEvent[];
  state: InningsState;
  bowlerName: string;
  oversDone: number;
  runsInOver: number;
}) {
  const batters = [state.striker, state.nonStriker].filter((n): n is string => !!n);
  const bowler = state.bowlingStats[bowlerName];
  return (
    <View
      style={{
        backgroundColor: colors.surfaceSelection,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 18,
        paddingHorizontal: 14,
        paddingVertical: 12,
        marginVertical: 12,
      }}
    >
      <View className="flex-row flex-wrap" style={{ gap: 8 }}>
        {balls.map((b, i) => {
          const t = ballLabel(b);
          return (
            <View
              key={i}
              className="items-center justify-center rounded-full"
              style={{ width: 30, height: 30, backgroundColor: b.isWicket ? colors.danger : colors.muted }}
            >
              <Text
                className="font-bold text-center"
                numberOfLines={2}
                style={{ color: "#FFFFFF", fontSize: t.length > 2 ? 8 : 13, lineHeight: t.length > 2 ? 9 : 16 }}
              >
                {t}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 10 }} />
      <View className="flex-row">
        <View className="flex-1" style={{ gap: 6 }}>
          {batters.map((name) => {
            const s = state.battingStats[name];
            return (
              <View key={name} className="flex-row items-center justify-between" style={{ paddingRight: 14 }}>
                <Text className="flex-1 font-medium" numberOfLines={1} style={{ fontSize: 15, color: colors.ink }}>
                  {name}
                </Text>
                <Text className="font-medium" style={{ fontSize: 15, color: colors.ink }}>
                  {s ? `${s.runs}(${s.balls})` : "0(0)"}
                </Text>
              </View>
            );
          })}
        </View>
        <View style={{ flex: 0.85, gap: 6 }}>
          <Text className="font-medium" numberOfLines={1} style={{ fontSize: 15, color: colors.ink }}>
            {bowlerName}
          </Text>
          {bowler ? (
            <Text className="font-medium" style={{ fontSize: 15, color: colors.ink }}>
              {formatOvers(bowler.legalBalls)} - {bowler.maidens} - {bowler.runsConceded} - {bowler.wickets}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 10 }} />
      <View className="flex-row items-center justify-between">
        {[
          { label: "Overs", value: String(oversDone) },
          { label: "Runs", value: String(runsInOver) },
          { label: "Score", value: `${state.runs}-${state.wickets}` },
        ].map((x) => (
          <Text key={x.label} className="font-bold" style={{ fontSize: 15, color: colors.primaryDark }}>
            {x.label}  {x.value}
          </Text>
        ))}
      </View>
    </View>
  );
}

// Match Centre "Balls" tab (live and completed): the picked innings'
// deliveries, newest first, labelled in over notation (2.6 = 6th ball of
// the 3rd over), with an end-of-over card on top of every finished over.
export default function MatchCentreBallsTab({
  match,
  innings,
  selectedInningsNumber,
  onSelectInnings,
}: {
  match: CricketMatchDetail;
  innings: BallsTabInnings[];
  selectedInningsNumber: number;
  onSelectInnings: (n: number) => void;
}) {
  if (innings.length === 0) {
    return (
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <Text className="text-muted text-sm text-center mt-10">No balls bowled yet.</Text>
      </ScrollView>
    );
  }

  const selected = innings.find((si) => si.inn.innings_number === selectedInningsNumber) ?? innings[innings.length - 1];
  const team = selected.inn.batting_team as "A" | "B";
  const rosterSize = (team === "A" ? match.team_a_players : match.team_b_players).length;
  const startingRuns = team === "A" ? match.team_a_penalty_runs : match.team_b_penalty_runs;
  const chronBalls = [...selected.inn.cricket_balls].sort((a, b) => a.seq - b.seq).map(ballRowToEvent);
  const overs = groupBallsByOver(chronBalls);

  let consumed = 0;
  const groups = overs.map((over, overIdx) => {
    consumed += over.length;
    const complete = over.filter(isLegal).length === 6;
    // The state at the end of a finished over, for its summary card.
    const state = complete
      ? replayInnings(
          chronBalls.slice(0, consumed),
          team,
          match.overs_limit,
          rosterSize,
          chronBalls[0].strikerName,
          chronBalls[0].nonStrikerName ?? "",
          startingRuns,
          match.last_man_stand,
          match.wickets_limit ?? null
        )
      : null;
    // A wide/no-ball doesn't use up a ball, so it carries the number of the
    // legal delivery that follows it — standard notation.
    let legal = 0;
    const labeled = over.map((ball) => {
      const label = `${overIdx}.${Math.min(legal + 1, 6)}`;
      if (isLegal(ball)) legal += 1;
      return { ball, label };
    });
    return {
      overIdx,
      labeled,
      state,
      bowlerName: over[over.length - 1].bowlerName,
      runsInOver: over.reduce((s, b) => s + b.runsBatted + b.extraRuns, 0),
    };
  });

  return (
    <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 40 }}>
      <InningsSwitch
        options={innings.map((si) => si.inn.innings_number)}
        selected={selected.inn.innings_number}
        onSelect={onSelectInnings}
      />
      {[...groups].reverse().map((g) => (
        <View key={g.overIdx}>
          {g.state ? (
            <OverSummaryCard
              balls={g.labeled.map((x) => x.ball)}
              state={g.state}
              bowlerName={g.bowlerName}
              oversDone={g.overIdx + 1}
              runsInOver={g.runsInOver}
            />
          ) : null}
          {[...g.labeled].reverse().map(({ ball, label }, i) => (
            <BallRow key={`${g.overIdx}-${i}`} ball={ball} label={label} />
          ))}
        </View>
      ))}
    </ScrollView>
  );
}
