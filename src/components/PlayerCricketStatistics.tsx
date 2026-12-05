import { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../constants/theme";
import {
  statisticsByFormat,
  matchWiseRows,
  FORMAT_LABEL,
  type CricketFormat,
  type MatchFigures,
} from "../lib/playerCricketStats";
import { usePlayerCricketFigures } from "./PlayerCricketOverview";
import { useImportedCricketStats } from "../hooks/useImportedCricketStats";
import { mergeStatisticsByFormat, hasImportedData } from "../lib/importedCricketStats";
import GradientFill from "./GradientFill";
import { SkeletonCardRows } from "./Skeleton";

type SubTab = "BAT" | "BOWL" | "FIELD" | "MATCH-WISE";
const SUB_TABS: SubTab[] = ["BAT", "BOWL", "FIELD", "MATCH-WISE"];
const FORMATS: CricketFormat[] = ["T10", "T20", "Club", "ODI"];
const LABEL_FLEX = 1.2;

function SubTabBar({ value, onChange }: { value: SubTab; onChange: (v: SubTab) => void }) {
  return (
    <View className="flex-row rounded-xl overflow-hidden" style={{ backgroundColor: colors.surfaceOverlay }}>
      {SUB_TABS.map((t) =>
        value === t ? (
          <Pressable key={t} onPress={() => onChange(t)} className="flex-1">
            <GradientFill className="items-center py-2">
              <Text className="text-xs font-bold text-jazba-white">{t}</Text>
            </GradientFill>
          </Pressable>
        ) : (
          <Pressable key={t} onPress={() => onChange(t)} className="flex-1 items-center py-2">
            <Text className="text-xs font-bold" style={{ color: colors.muted }}>
              {t}
            </Text>
          </Pressable>
        )
      )}
    </View>
  );
}

function StatsTable({ rows }: { rows: { label: string; values: (string | number)[] }[] }) {
  return (
    <View className="mt-4">
      <View className="flex-row pb-2" style={{ borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View style={{ flex: LABEL_FLEX }} />
        {FORMATS.map((fmt) => (
          <Text key={fmt} className="font-bold text-center" style={{ flex: 1, fontSize: 13, color: "#0D9488" }}>
            {FORMAT_LABEL[fmt]}
          </Text>
        ))}
      </View>
      {rows.map((row) => (
        <View key={row.label} className="flex-row items-center py-2.5" style={{ borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Text className="text-ink font-bold" style={{ flex: LABEL_FLEX, fontSize: 14 }}>
            {row.label}
          </Text>
          {row.values.map((v, i) => (
            <Text key={i} className="text-ink text-center" style={{ flex: 1, fontSize: 14 }}>
              {v}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function MatchWiseCard({ row }: { row: { matchId: string; date: string; format: CricketFormat; opponentTeamName: string; batting: MatchFigures["batting"]; bowling: MatchFigures["bowling"] } }) {
  const dateLabel = new Date(row.date).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });
  return (
    <View className="rounded-2xl p-4 mb-3" style={{ backgroundColor: colors.surfaceOverlay }}>
      <Text className="text-ink font-bold text-sm mb-3">
        {row.format} - {dateLabel} vs {row.opponentTeamName.toUpperCase()}
      </Text>
      {row.batting ? (
        <>
          <View className="flex-row justify-between">
            {["Bat Order", "Runs", "Balls", "Fours", "Sixes", "SR"].map((h) => (
              <Text key={h} className="text-muted text-xs flex-1 text-center">{h}</Text>
            ))}
          </View>
          <View className="flex-row justify-between mt-1.5">
            {[
              row.batting.position,
              row.batting.runs,
              row.batting.balls,
              row.batting.fours,
              row.batting.sixes,
              row.batting.balls > 0 ? ((row.batting.runs / row.batting.balls) * 100).toFixed(1) : "0.0",
            ].map((v, i) => (
              <Text key={i} className="text-ink font-bold text-sm flex-1 text-center">{v}</Text>
            ))}
          </View>
        </>
      ) : null}
      {row.bowling ? (
        <>
          <View className="flex-row justify-between mt-3">
            {["Overs", "Runs", "Maidens", "Wickets", "Eco."].map((h) => (
              <Text key={h} className="text-muted text-xs flex-1 text-center">{h}</Text>
            ))}
          </View>
          <View className="flex-row justify-between mt-1.5">
            {[
              `${Math.floor(row.bowling.legalBalls / 6)}.${row.bowling.legalBalls % 6}`,
              row.bowling.runsConceded,
              row.bowling.maidens,
              row.bowling.wickets,
              row.bowling.legalBalls > 0 ? ((row.bowling.runsConceded / row.bowling.legalBalls) * 6).toFixed(1) : "0.0",
            ].map((v, i) => (
              <Text key={i} className="text-ink font-bold text-sm flex-1 text-center">{v}</Text>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

export default function PlayerCricketStatistics({ fullName, sportId, userId }: { fullName: string; sportId?: string | null; userId?: string | null }) {
  const { data: figures, isLoading: figuresLoading } = usePlayerCricketFigures(fullName, sportId);
  // Career stats a superadmin imported from Excel (Super Admin → Import
  // Profile) — added on top of the scored-match numbers below.
  const { data: imported, isLoading: importedLoading } = useImportedCricketStats(userId, sportId);
  const isLoading = figuresLoading || importedLoading;
  const [subTab, setSubTab] = useState<SubTab>("BAT");

  if (isLoading) return <View className="mt-4"><SkeletonCardRows count={3} /></View>;
  if ((!figures || figures.length === 0) && !hasImportedData(imported)) {
    return (
      <View className="items-center py-10">
        <Ionicons name="stats-chart-outline" size={32} color={colors.muted} />
        <Text className="text-muted text-sm mt-2">No data yet</Text>
      </View>
    );
  }

  const stats = mergeStatisticsByFormat(statisticsByFormat(figures ?? []), imported);

  return (
    <View>
      <SubTabBar value={subTab} onChange={setSubTab} />

      {subTab === "BAT" ? (
        <StatsTable
          rows={[
            { label: "Matches", values: FORMATS.map((f) => stats.matches[f]) },
            { label: "Innings", values: FORMATS.map((f) => stats.batting[f].innings) },
            { label: "Runs", values: FORMATS.map((f) => stats.batting[f].runs) },
            { label: "Balls", values: FORMATS.map((f) => stats.batting[f].balls) },
            { label: "Highest", values: FORMATS.map((f) => `${stats.batting[f].highScore}${stats.batting[f].highScoreNotOut ? "*" : ""}`) },
            { label: "Average", values: FORMATS.map((f) => stats.batting[f].average.toFixed(1)) },
            { label: "SR", values: FORMATS.map((f) => stats.batting[f].strikeRate.toFixed(1)) },
            { label: "Not Out", values: FORMATS.map((f) => stats.batting[f].notOuts) },
            { label: "Ducks", values: FORMATS.map((f) => stats.batting[f].ducks) },
            { label: "100s", values: FORMATS.map((f) => stats.batting[f].hundreds) },
            { label: "50s", values: FORMATS.map((f) => stats.batting[f].fifties) },
            { label: "30s", values: FORMATS.map((f) => stats.batting[f].thirties) },
            { label: "6s", values: FORMATS.map((f) => stats.batting[f].sixes) },
            { label: "4s", values: FORMATS.map((f) => stats.batting[f].fours) },
          ]}
        />
      ) : null}

      {subTab === "BOWL" ? (
        <StatsTable
          rows={[
            { label: "Matches", values: FORMATS.map((f) => stats.matches[f]) },
            { label: "Innings", values: FORMATS.map((f) => stats.bowling[f].innings) },
            { label: "Balls", values: FORMATS.map((f) => stats.bowling[f].balls) },
            { label: "Runs", values: FORMATS.map((f) => stats.bowling[f].runs) },
            { label: "Dots", values: FORMATS.map((f) => stats.bowling[f].dots) },
            { label: "Maidens", values: FORMATS.map((f) => stats.bowling[f].maidens) },
            { label: "Wickets", values: FORMATS.map((f) => stats.bowling[f].wickets) },
            { label: "Average", values: FORMATS.map((f) => (stats.bowling[f].wickets > 0 ? stats.bowling[f].average.toFixed(1) : "0.0")) },
            { label: "Economy", values: FORMATS.map((f) => stats.bowling[f].economy.toFixed(1)) },
            { label: "SR", values: FORMATS.map((f) => (stats.bowling[f].wickets > 0 ? stats.bowling[f].strikeRate.toFixed(1) : "0.0")) },
            { label: "3w", values: FORMATS.map((f) => stats.bowling[f].threeWickets) },
            { label: "5w", values: FORMATS.map((f) => stats.bowling[f].fiveWickets) },
          ]}
        />
      ) : null}

      {subTab === "FIELD" ? (
        <StatsTable
          rows={[
            { label: "Catches", values: FORMATS.map((f) => stats.fielding[f].catches) },
            { label: "Stumpings", values: FORMATS.map((f) => stats.fielding[f].stumpings) },
            { label: "Runouts", values: FORMATS.map((f) => stats.fielding[f].runouts) },
          ]}
        />
      ) : null}

      {subTab === "MATCH-WISE" ? (
        <View className="mt-4">
          {matchWiseRows(figures ?? []).map((row) => (
            <MatchWiseCard key={row.matchId} row={row} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
