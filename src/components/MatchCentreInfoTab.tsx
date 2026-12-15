import { useState } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { colors, cardShadow } from "../constants/theme";
import GeneratedEntityVisual from "./GeneratedEntityVisual";
import type { CricketMatchDetail } from "../lib/api/cricket";
import { fetchCricketHeadToHead, type CricketMatchContext } from "../lib/api/cricketMatchInfo";
import type { SquadVisual } from "../lib/api/tournamentMatches";
import { formatOvers, type InningsState } from "../lib/cricketScoring";
import type { BallsTabInnings } from "./MatchCentreBallsTab";

type SubTab = "info" | "squad" | "compare" | "h2h";
const SUB_TABS: { key: SubTab; label: string }[] = [
  { key: "info", label: "INFO" },
  { key: "squad", label: "SQUAD" },
  { key: "compare", label: "COMPARE" },
  { key: "h2h", label: "HEAD TO HEAD" },
];

const FORMAT_LABELS: Record<string, string> = { T10: "T10", T20: "T20", ODI: "One Day", Club: "Test" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "09 Dec 2026  10:00" (device's local time).
function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}  ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function ballType(sportName: string | null): string {
  const s = (sportName ?? "").trim().toLowerCase();
  if (s === "hard ball") return "Leather Ball";
  if (s === "tape ball") return "Tape Ball";
  return sportName?.trim() || "—";
}

function TeamVisual({ name, squad, size }: { name: string; squad: SquadVisual | null | undefined; size: number }) {
  return squad ? (
    <GeneratedEntityVisual id={squad.id} name={squad.name} sport={squad.sport} kind={squad.kind} imageUrl={squad.imageUrl} size={size} />
  ) : (
    <GeneratedEntityVisual id={`cricket-team:${name}`} name={name} kind="team" size={size} />
  );
}

function SubTabBar({ selected, onSelect }: { selected: SubTab; onSelect: (t: SubTab) => void }) {
  return (
    <View className="items-center" style={{ marginBottom: 8 }}>
      <View
        className="flex-row overflow-hidden"
        style={{ borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSelection }}
      >
        {SUB_TABS.map((t, i) => {
          const on = t.key === selected;
          return (
            <Pressable
              key={t.key}
              onPress={() => onSelect(t.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={{
                paddingHorizontal: 13,
                paddingVertical: 9,
                backgroundColor: on ? colors.ink : "transparent",
                borderLeftWidth: i > 0 ? 1 : 0,
                borderLeftColor: colors.border,
              }}
            >
              <Text className="font-bold" style={{ fontSize: 13, letterSpacing: 0.4, color: on ? colors.surface : colors.inkSecondary }}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function TeamsHeader({ match, context }: { match: CricketMatchDetail; context: CricketMatchContext | undefined }) {
  const tm = context?.tournamentMatch;
  return (
    <View className="flex-row" style={{ paddingTop: 26, paddingBottom: 20 }}>
      {[
        { name: match.team_a_name, squad: tm?.team_a?.squad },
        { name: match.team_b_name, squad: tm?.team_b?.squad },
      ].map((t, i) => (
        <View key={i} className="flex-1 items-center" style={{ paddingHorizontal: 8 }}>
          <TeamVisual name={t.name} squad={t.squad} size={88} />
          <Text className="font-bold text-center" numberOfLines={2} style={{ fontSize: 16, color: colors.ink, marginTop: 12 }}>
            {t.name.toUpperCase()}
          </Text>
        </View>
      ))}
    </View>
  );
}

function InfoRows({ match, context }: { match: CricketMatchDetail; context: CricketMatchContext | undefined }) {
  const tm = context?.tournamentMatch ?? null;
  const game = context?.game ?? null;
  const playersPerSide =
    game?.playersPerTeam ?? Math.max(match.team_a_players.length, match.team_b_players.length);
  const stage = context?.poolName ?? tm?.manual_stage_name ?? (tm ? `Round ${tm.round}` : null);
  const tossTeam = match.toss_winner === "A" ? match.team_a_name : match.toss_winner === "B" ? match.team_b_name : null;
  const rows: { label: string; value: string }[] = [
    { label: game && !game.isTournament ? "Game" : "Tournament", value: game?.title ?? "—" },
    { label: "Club", value: context?.clubName ?? "—" },
    { label: "Match Title", value: stage ? `${stage.toUpperCase()} Match` : `${match.team_a_name} vs ${match.team_b_name}` },
    { label: "Format", value: FORMAT_LABELS[match.format] ?? match.format ?? "—" },
    { label: "Ball Type", value: ballType(context?.sportName ?? null) },
    { label: "Season", value: game?.season ?? "—" },
    { label: "Playing", value: playersPerSide > 0 ? `${playersPerSide} Per Side` : "—" },
    { label: "Overs", value: String(match.overs_limit) },
    { label: "Venue", value: match.venue?.trim() || tm?.venue_name?.trim() || "—" },
    { label: "Date & Time", value: formatDateTime(tm?.scheduled_at ?? match.created_at) },
    { label: "Toss Won By", value: tossTeam ?? "—" },
    { label: "Decided To", value: match.toss_decision === "BAT" ? "Bat" : match.toss_decision === "BOWL" ? "Bowl" : "—" },
    { label: "Scorer", value: context?.scorerName ?? "—" },
    { label: "Match ID", value: match.scoring_code ?? "—" },
  ];
  return (
    <View style={{ paddingTop: 10 }}>
      {rows.map((r) => (
        <View key={r.label} className="flex-row" style={{ paddingVertical: 9, paddingHorizontal: 40, gap: 12 }}>
          <Text className="font-semibold" style={{ width: "44%", fontSize: 16, color: colors.ink }}>
            {r.label}
          </Text>
          <Text className="flex-1 font-semibold" style={{ fontSize: 16, color: colors.muted }}>
            {r.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

function SquadLists({ match, context }: { match: CricketMatchDetail; context: CricketMatchContext | undefined }) {
  const tm = context?.tournamentMatch;
  const sides = [
    { name: match.team_a_name, squad: tm?.team_a?.squad, players: match.team_a_players },
    { name: match.team_b_name, squad: tm?.team_b?.squad, players: match.team_b_players },
  ];
  return (
    <View className="flex-row" style={{ gap: 12, paddingTop: 16 }}>
      {sides.map((s, i) => (
        <View key={i} className="flex-1 bg-surface rounded-2xl p-3" style={cardShadow}>
          <View className="items-center" style={{ marginBottom: 10 }}>
            <TeamVisual name={s.name} squad={s.squad} size={44} />
            <Text className="font-bold text-center" numberOfLines={2} style={{ fontSize: 14, color: colors.ink, marginTop: 6 }}>
              {s.name.toUpperCase()}
            </Text>
          </View>
          {s.players.length === 0 ? (
            <Text className="text-muted text-xs text-center">No players added.</Text>
          ) : (
            s.players.map((p, idx) => (
              <View
                key={`${p}-${idx}`}
                className="flex-row items-center"
                style={{ paddingVertical: 8, gap: 8, borderTopWidth: idx > 0 ? 1 : 0, borderTopColor: colors.border }}
              >
                <Text className="font-bold" style={{ width: 20, fontSize: 12, color: colors.muted }}>{idx + 1}</Text>
                <Text className="flex-1 font-medium" numberOfLines={1} style={{ fontSize: 14, color: colors.ink }}>{p}</Text>
              </View>
            ))
          )}
        </View>
      ))}
    </View>
  );
}

// Both sides' figures from this match, side by side.
function CompareTable({ match, innings }: { match: CricketMatchDetail; innings: BallsTabInnings[] }) {
  const sideStats = (team: "A" | "B") => {
    const batting = innings.filter((si) => si.inn.batting_team === team).map((si) => si.state);
    const bowling = innings.filter((si) => si.inn.batting_team !== team).map((si) => si.state);
    const sum = (f: (s: InningsState) => number) => batting.reduce((t, s) => t + f(s), 0);
    const batters = batting.flatMap((s) => Object.entries(s.battingStats));
    const topBat = batters.sort((a, b) => b[1].runs - a[1].runs)[0];
    const bowlers = bowling.flatMap((s) => Object.entries(s.bowlingStats));
    const topBowl = bowlers.sort((a, b) => b[1].wickets - a[1].wickets || a[1].runsConceded - b[1].runsConceded)[0];
    const runs = sum((s) => s.runs);
    const balls = sum((s) => s.legalBalls);
    return {
      played: batting.length > 0,
      score: `${runs}-${sum((s) => s.wickets)}`,
      overs: formatOvers(balls),
      runRate: balls > 0 ? ((runs / balls) * 6).toFixed(2) : "0.00",
      fours: String(batters.reduce((t, [, b]) => t + b.fours, 0)),
      sixes: String(batters.reduce((t, [, b]) => t + b.sixes, 0)),
      extras: String(sum((s) => s.extras.wide + s.extras.noball + s.extras.bye + s.extras.legbye + s.extras.penalty)),
      topBat: topBat ? `${topBat[0]} ${topBat[1].runs}(${topBat[1].balls})` : "—",
      topBowl: topBowl ? `${topBowl[0]} ${topBowl[1].wickets}/${topBowl[1].runsConceded}` : "—",
    };
  };
  const a = sideStats("A");
  const b = sideStats("B");
  if (!a.played && !b.played) {
    return <Text className="text-muted text-sm text-center" style={{ marginTop: 40 }}>The comparison shows once the match starts.</Text>;
  }
  const rows: { label: string; a: string; b: string }[] = [
    { label: "Score", a: a.played ? a.score : "—", b: b.played ? b.score : "—" },
    { label: "Overs", a: a.played ? a.overs : "—", b: b.played ? b.overs : "—" },
    { label: "Run Rate", a: a.played ? a.runRate : "—", b: b.played ? b.runRate : "—" },
    { label: "Fours", a: a.fours, b: b.fours },
    { label: "Sixes", a: a.sixes, b: b.sixes },
    { label: "Extras Received", a: a.extras, b: b.extras },
    { label: "Top Batter", a: a.topBat, b: b.topBat },
    { label: "Best Bowler", a: a.topBowl, b: b.topBowl },
  ];
  return (
    <View className="bg-surface rounded-2xl p-4" style={{ ...cardShadow, marginTop: 16 }}>
      <View className="flex-row" style={{ marginBottom: 6 }}>
        <Text className="flex-1 font-bold" numberOfLines={1} style={{ fontSize: 13, color: colors.primaryDark }}>{match.team_a_name}</Text>
        <Text className="flex-1 font-bold text-right" numberOfLines={1} style={{ fontSize: 13, color: colors.primaryDark }}>{match.team_b_name}</Text>
      </View>
      {rows.map((r) => (
        <View key={r.label} style={{ paddingVertical: 9, borderTopWidth: 1, borderTopColor: colors.border }}>
          <Text className="text-center font-semibold" style={{ fontSize: 12, color: colors.muted, marginBottom: 3 }}>{r.label}</Text>
          <View className="flex-row" style={{ gap: 12 }}>
            <Text className="flex-1 font-bold" numberOfLines={1} style={{ fontSize: 14, color: colors.ink }}>{r.a}</Text>
            <Text className="flex-1 font-bold text-right" numberOfLines={1} style={{ fontSize: 14, color: colors.ink }}>{r.b}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function HeadToHead({ match }: { match: CricketMatchDetail }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["cricketHeadToHead", match.team_a_name, match.team_b_name, match.id],
    queryFn: () => fetchCricketHeadToHead(match.team_a_name, match.team_b_name, match.id),
  });
  if (isLoading) return <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />;
  if (isError) return <Text className="text-muted text-sm text-center" style={{ marginTop: 40 }}>Could not load head to head.</Text>;
  const past = data ?? [];
  const wonBy = (name: string) => past.filter((m) => (m.resultSummary ?? "").startsWith(`${name} won`)).length;
  const aWins = wonBy(match.team_a_name);
  const bWins = wonBy(match.team_b_name);
  const others = past.length - aWins - bWins;
  return (
    <View style={{ marginTop: 16, gap: 12 }}>
      <View className="bg-surface rounded-2xl p-4" style={cardShadow}>
        <Text className="text-center font-semibold" style={{ fontSize: 13, color: colors.muted }}>
          {past.length} previous {past.length === 1 ? "match" : "matches"}
        </Text>
        <View className="flex-row items-center" style={{ marginTop: 12 }}>
          {[
            { label: match.team_a_name, value: aWins },
            { label: "Tied / NR", value: others },
            { label: match.team_b_name, value: bWins },
          ].map((x) => (
            <View key={x.label} className="flex-1 items-center">
              <Text className="font-extrabold" style={{ fontSize: 26, color: colors.primary }}>{x.value}</Text>
              <Text className="text-center font-semibold" numberOfLines={2} style={{ fontSize: 12, color: colors.ink, marginTop: 2 }}>
                {x.label}
              </Text>
            </View>
          ))}
        </View>
      </View>
      {past.length === 0 ? (
        <Text className="text-muted text-sm text-center">These teams haven't played each other before.</Text>
      ) : (
        past.map((m) => (
          <View key={m.id} className="bg-surface rounded-2xl p-4" style={cardShadow}>
            <Text className="font-bold" numberOfLines={1} style={{ fontSize: 14, color: colors.ink }}>
              {m.teamAName} vs {m.teamBName}
            </Text>
            <Text className="font-semibold" style={{ fontSize: 13, color: colors.primaryDark, marginTop: 4 }}>
              {m.resultSummary ?? "Completed"}
            </Text>
            <Text style={{ fontSize: 12, color: colors.muted, marginTop: 4 }}>{formatDateTime(m.completedAt ?? m.createdAt)}</Text>
          </View>
        ))
      )}
    </View>
  );
}

// Match Centre "Info" tab — Info / Squad / Compare / Head To Head.
export default function MatchCentreInfoTab({
  match,
  context,
  contextLoading,
  innings,
}: {
  match: CricketMatchDetail;
  context: CricketMatchContext | undefined;
  contextLoading: boolean;
  innings: BallsTabInnings[];
}) {
  const [sub, setSub] = useState<SubTab>("info");
  return (
    <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 40 }}>
      <SubTabBar selected={sub} onSelect={setSub} />
      {sub === "info" ? (
        <>
          <TeamsHeader match={match} context={context} />
          <View style={{ height: 1, backgroundColor: colors.border }} />
          {contextLoading && !context ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
          ) : (
            <InfoRows match={match} context={context} />
          )}
        </>
      ) : sub === "squad" ? (
        <SquadLists match={match} context={context} />
      ) : sub === "compare" ? (
        <CompareTable match={match} innings={innings} />
      ) : (
        <HeadToHead match={match} />
      )}
    </ScrollView>
  );
}
