import PullToRefresh from "../../components/PullToRefresh";
import { useAppScorecardMatches } from "../../hooks/useAppScorecardMatches";
import FieldInput from "../../components/FieldInput";
import { useMemo, useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandButton, BrandCrest } from "../../components/BrandForm";
import { BrandPill } from "../../components/HomeWideCards";
import { View, Text, Pressable, FlatList, Alert, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, cardShadow, primaryButtonShadow } from "../../constants/theme";
import { useAuthStore } from "../../store/authStore";
import { useMyFootballMatches, useDeleteFootballMatch } from "../../hooks/useFootball";
import { findFootballMatchByCode, friendlyFootballError, goalRowToEvent, type FootballMatchDetail } from "../../lib/api/football";
import ViewScoringPanel from "../../components/ViewScoringPanel";
import { SkeletonCardRows } from "../../components/Skeleton";
import { computeScoreSummary, type Phase } from "../../lib/footballScoring";
import Bouncy from "../../components/Bouncy";
import TeamCrest from "../../components/TeamCrest";
import GradientFill from "../../components/GradientFill";
import type { ScorecardStackParamList } from "../../navigation/ScorecardStackNavigator";

type Nav = NativeStackNavigationProp<ScorecardStackParamList, "FootballHome">;
type TabKey = "all" | "live" | "completed" | "view";

const TABS: { key: TabKey; label: string }[] = [
  { key: "all", label: "All Matches" },
  { key: "live", label: "Live" },
  { key: "completed", label: "Completed" },
  { key: "view", label: "View Scoring" },
];

const PHASE_SHORT_LABEL: Partial<Record<Phase, string>> = {
  FIRST_HALF: "1st Half",
  HALF_TIME: "Half-Time",
  SECOND_HALF: "2nd Half",
  FULL_TIME: "Full-Time",
  EXTRA_TIME_FIRST: "Extra Time",
  EXTRA_TIME_BREAK: "Extra Time",
  EXTRA_TIME_SECOND: "Extra Time",
  EXTRA_TIME_FULL_TIME: "Extra Time",
  PENALTIES: "Penalties",
};

export function computeCurrentScore(match: FootballMatchDetail) {
  const goals = [...match.football_goals].sort((a, b) => a.seq - b.seq).map(goalRowToEvent);
  const summary = computeScoreSummary(goals, match.phase as Phase, !!match.extra_time_first_kickoff_at);
  return summary.current;
}

function MatchCard({
  match,
  onPress,
  onDelete,
}: {
  match: FootballMatchDetail;
  onPress: () => void;
  onDelete: () => void;
}) {
  const isLive = match.status === "IN_PROGRESS";
  // Full time reached but the scorer hasn't ended the match (or started
  // extra time) yet — not really "live", so it isn't labelled that way.
  const awaitingResult = isLive && (match.phase === "FULL_TIME" || match.phase === "EXTRA_TIME_FULL_TIME");
  const score = useMemo(() => computeCurrentScore(match), [match]);
  const dateLabel = new Date(match.created_at).toLocaleDateString("en-PK", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <Bouncy
      onPress={onPress}
      onLongPress={onDelete}
      scaleTo={0.98}
      style={{ ...cardShadow, backgroundColor: colors.surface, borderRadius: 18 }}
    >
      <View className="bg-surface border border-border overflow-hidden" style={{ borderRadius: 18, position: "relative" }}>

        <View className="flex-row items-center justify-between px-4 pt-3 pb-2">
          {awaitingResult ? (
            <BrandPill label="Full-Time" kind="line" />
          ) : isLive ? (
            <View className="flex-row items-center" style={{ gap: 5 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.blaze }} />
              <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 14, letterSpacing: 1.2, color: colors.primaryDark }}>LIVE</Text>
            </View>
          ) : (
            <BrandPill label="Completed" kind="line" />
          )}
          {isLive && (
            <Text className="text-muted text-sm">{awaitingResult ? "Result pending" : PHASE_SHORT_LABEL[match.phase as Phase] ?? ""}</Text>
          )}
          <Pressable onPress={onDelete} hitSlop={8} accessibilityLabel="Delete match" style={{ marginLeft: 10 }}>
            <Ionicons name="trash-outline" size={15} color={colors.muted} />
          </Pressable>
        </View>

        <View className="flex-row items-center justify-between px-6 pb-2">
          <View className="items-center" style={{ width: 76 }}>
            <BrandCrest name={match.team_a_name} size={34} />
            <Text className="text-ink font-bold text-sm mt-1 text-center" numberOfLines={1}>
              {match.team_a_name}
            </Text>
          </View>

          <View className="items-center flex-1">
            <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 24, color: colors.primaryDark }}>
              {score.a} - {score.b}
            </Text>
          </View>

          <View className="items-center" style={{ width: 76 }}>
            <BrandCrest name={match.team_b_name} size={34} />
            <Text className="text-ink font-bold text-sm mt-1 text-center" numberOfLines={1}>
              {match.team_b_name}
            </Text>
          </View>
        </View>

        {!isLive && match.result_summary ? (
          <Text className="text-primary text-xs font-semibold text-center pb-1" numberOfLines={1}>
            {match.result_summary}
          </Text>
        ) : null}

        <View className="h-px bg-border" />

        <View className="flex-row items-center px-4 py-2.5" style={{ gap: 8 }}>
          <Ionicons name="calendar-outline" size={15} color={colors.muted} />
          <Text className="text-muted text-sm">{dateLabel}</Text>
          {match.venue ? (
            <>
              <View style={{ width: 1, height: 14, backgroundColor: colors.border }} />
              <Ionicons name="location-outline" size={15} color={colors.muted} />
              <Text className="text-muted text-sm flex-1" numberOfLines={1}>
                {match.venue}
              </Text>
            </>
          ) : null}
        </View>
      </View>
    </Bouncy>
  );
}

export default function FootballHomeScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: matches, isLoading: myLoading, refetch: myRefetch, isRefetching: myRefetching } = useMyFootballMatches(userId);
  const deleteMatch = useDeleteFootballMatch();
  const [activeTab, setActiveTab] = useState<TabKey>("all");

  const handleDelete = (match: FootballMatchDetail) => {
    Alert.alert(
      "Delete Match",
      `Delete the scorecard for ${match.team_a_name} vs ${match.team_b_name}? This can't be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () =>
            deleteMatch.mutate(match.id, {
              onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not delete match.")),
            }),
        },
      ]
    );
  };

  const handleLookupScoringCode = async (code: string) => {
    const result = await findFootballMatchByCode(code);
    if (result) navigation.navigate("FootballLiveScoring", { matchId: result.id });
    return result?.id ?? null;
  };

  // All Matches / Live / Completed list every match of this sport in the
  // app (searchable by match ID).
  const [idSearch, setIdSearch] = useState("");
  const isAppWideTab = activeTab === "all" || activeTab === "live" || activeTab === "completed";
  const appWide = useAppScorecardMatches<FootballMatchDetail>("football_matches", "*, football_goals(*), football_penalty_kicks(*)", activeTab, idSearch);
  const isLoading = isAppWideTab ? appWide.isLoading : myLoading;
  const refetch = isAppWideTab ? appWide.refetch : myRefetch;
  const isRefetching = isAppWideTab ? appWide.isRefetching : myRefetching;

  const allMatches = matches ?? [];
  const filteredMatches = isAppWideTab ? (appWide.data ?? []) : allMatches;

  return (
    <View className="flex-1 bg-app">
      {/* Brandbook header: title, New Match pill and the tabs inside the
          dark banner. */}
      <BrandHeader style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, marginBottom: 20 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => navigation.navigate("ScorecardHome")} />
          <BrandHeaderTitle title="Football" subtitle="Track and manage matches" />
          <BrandHeaderPill active icon="add" label="New Match" onPress={() => navigation.navigate("FootballNewMatch")} />
        </View>
        <View style={{ marginTop: 16, marginHorizontal: -16, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)" }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 18 }}>
            {TABS.map((tab) => {
              const selected = activeTab === tab.key;
              return (
                <Pressable key={tab.key} onPress={() => setActiveTab(tab.key)} style={{ paddingTop: 13 }}>
                  <View className="flex-row items-center" style={{ gap: 5 }}>
                    {tab.key === "live" ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.blaze }} /> : null}
                    <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 15, letterSpacing: 1.4, textTransform: "uppercase", color: selected ? "#FFFFFF" : "rgba(255,255,255,0.5)" }} numberOfLines={1}>
                      {tab.label}
                    </Text>
                  </View>
                  <View style={{ height: 3, marginTop: 10, borderRadius: 2, backgroundColor: selected ? colors.blaze : "transparent" }} />
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </BrandHeader>

      {isAppWideTab ? (
        <View style={{ paddingHorizontal: 14, marginTop: -6, marginBottom: 12 }}>
          <FieldInput
            value={idSearch}
            onChangeText={setIdSearch}
            placeholder="Search by match ID"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={16}
            left={<Ionicons name="search" size={17} color={colors.muted} style={{ marginRight: 8 }} />}
            right={
              idSearch ? (
                <Pressable onPress={() => setIdSearch("")} hitSlop={8} accessibilityLabel="Clear search">
                  <Ionicons name="close-circle" size={18} color={colors.muted} />
                </Pressable>
              ) : null
            }
          />
        </View>
      ) : null}

      {activeTab === "view" ? (
        <ViewScoringPanel onLookup={handleLookupScoringCode} />
      ) : isLoading ? (
        <View className="px-5">
          <SkeletonCardRows />
        </View>
      ) : (
        <FlatList
          data={filteredMatches}
          // Keyed by status too so a card that flips LIVE -> COMPLETED while this
          // screen is covered by Live Scoring remounts fresh, and clipped-subview
          // recycling is off — otherwise Android can leave that card drawn blank.
          keyExtractor={(item) => `${item.id}:${item.status}`}
          removeClippedSubviews={false}
          contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 30, gap: 10 }}
          refreshControl={<PullToRefresh refreshing={isRefetching} onRefresh={refetch} />}
          ListFooterComponent={
            <View
              className="items-center"
              style={{ marginTop: filteredMatches.length > 0 ? 4 : 8, paddingVertical: 26, paddingHorizontal: 18, borderRadius: 18, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.border }}
            >
              <View className="items-center justify-center" style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: colors.primaryLight, marginBottom: 10 }}>
                <Ionicons name="trophy-outline" size={24} color={colors.primaryDark} />
              </View>
              <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 21, textTransform: "uppercase" }}>No matches yet</Text>
              <Text className="text-muted text-center" style={{ fontSize: 12, lineHeight: 17, marginTop: 6 }}>
                Create a new match to start keeping score and track your games here.
              </Text>
              <BrandButton label="New Match" icon="add" small onPress={() => navigation.navigate("FootballNewMatch")} style={{ marginTop: 14, paddingHorizontal: 18 }} />
            </View>
          }
          renderItem={({ item }) => (
            <MatchCard
              match={item}
              onPress={() => navigation.navigate("FootballLiveScoring", { matchId: item.id })}
              onDelete={() =>
                item.user_id === userId
                  ? handleDelete(item)
                  : Alert.alert("Not allowed", "Only the person who created this scorecard can delete it.")
              }
            />
          )}
        />
      )}
    </View>
  );
}
