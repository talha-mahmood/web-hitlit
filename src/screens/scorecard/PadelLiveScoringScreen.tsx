import { useEffect, useMemo, useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandButton } from "../../components/BrandForm";
import { OnPrimaryContext } from "../../lib/fontPolyfill";
import { useQueryClient } from "@tanstack/react-query";
import { View, Text, Pressable, ScrollView, ActivityIndicator, Alert } from "react-native";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { colors, cardShadow, primaryButtonShadow } from "../../constants/theme";
import { usePadelMatch, useAddPadelPoint, useDeleteLastPadelPoint, useCompletePadelMatch , usePadelPendingCount } from "../../hooks/usePadel";
import { useNetworkStore } from "../../store/networkStore";
import { useSyncScorecardMatchResult } from "../../hooks/useTournamentMatches";
import { friendlyPadelError, pointRowToEvent } from "../../lib/api/padel";
import { replayPadelMatch, formatSetScore, matchResultSummary, type PadelMatchConfig, type Team } from "../../lib/padelScoring";
import { getSportImage } from "../../lib/sportImages";
import TeamCrest from "../../components/TeamCrest";
import GradientFill, { SunsetBackdrop } from "../../components/GradientFill";
import GradientActionButton from "../../components/GradientActionButton";
import OutlineActionButton from "../../components/OutlineActionButton";
import type { ScorecardStackParamList } from "../../navigation/ScorecardStackNavigator";
import ScoringCodeBadge from "../../components/ScoringCodeBadge";
import { useAuthStore } from "../../store/authStore";
import { useProfileStore } from "../../store/profileStore";
import { supabase } from "../../lib/supabase";
import { uniqueChannelName } from "../../lib/realtimeChannel";
import { buildGenericMatchReportHtml } from "../../lib/matchReport/genericMatchReport";
import { generateAndShareMatchReport } from "../../lib/matchReport/pdfShare";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";

type Route = RouteProp<ScorecardStackParamList, "PadelLiveScoring">;
type Nav = NativeStackNavigationProp<ScorecardStackParamList, "PadelLiveScoring">;

// Small avatar circle (player initial) used on the team header cards — the
// app only stores player names as free text for these matches (no linked
// profile/avatar), so an initial-in-a-circle is the closest honest stand-in
// for a photo.
function TeamPlayerAvatar({ name, color, bg }: { name: string; color: string; bg: string }) {
  return (
    <View className="items-center justify-center rounded-full" style={{ width: 22, height: 22, backgroundColor: bg }}>
      <Text className="font-bold" style={{ fontSize: 10, color }}>
        {(name.trim().charAt(0) || "?").toUpperCase()}
      </Text>
    </View>
  );
}

// Faint decorative dot grid for a card corner (SETS card background flair).
function DotGridCorner({ side }: { side: "left" | "right" }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        top: 14,
        ...(side === "left" ? { left: 14 } : { right: 14 }),
        flexDirection: "row",
        flexWrap: "wrap",
        width: 32,
      }}
    >
      {Array.from({ length: 16 }).map((_, i) => (
        <View key={i} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: colors.border, margin: 2 }} />
      ))}
    </View>
  );
}

// A single team's live game-point value as a colored pill instead of plain
// centered text.
function ScorePill({ value, color, bg }: { value: string | number; color: string; bg: string }) {
  return (
    <View
      className="items-center justify-center rounded-2xl"
      style={{ minWidth: 84, paddingVertical: 14, paddingHorizontal: 18, backgroundColor: bg }}
    >
      <Text className="font-extrabold" style={{ fontSize: 32, color }}>
        {value}
      </Text>
    </View>
  );
}

export default function PadelLiveScoringScreen() {
  const { params } = useRoute<Route>();
  const navigation = useNavigation<Nav>();
  // Goes back to wherever the scorer came from — the sport's match list in
  // the Scorecard tab, or a tournament's match list when started from
  // "Go To Scorecard" (that route doesn't exist in the other tab stacks).
  const leaveScorecard = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate("PadelHome"));
  const insets = useSafeAreaInsets();
  const { data: match, isLoading } = usePadelMatch(params.matchId);
  // Anyone with the match's scoring code can open this screen to watch
  // (e.g. via "View Scoring"), but only the match's own creator should be
  // able to actually add points / undo / complete it.
  const currentUserId = useAuthStore((s) => s.session?.user.id);
  const isScorer = !!currentUserId && !!match && currentUserId === match.user_id;
  const qc = useQueryClient();

  // Live push for every viewer (not just the scorer) — a point the scorer
  // just added, or a match-level change, lands here instantly instead of
  // needing a manual refresh. Same pattern cricket's live scoring already
  // uses.
  useEffect(() => {
    if (!params.matchId) return;
    const channel = supabase
      .channel(uniqueChannelName(`padelLiveScoring:${params.matchId}`))
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "padel_matches", filter: `id=eq.${params.matchId}` },
        () => qc.invalidateQueries({ queryKey: ["padelMatch", params.matchId] })
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "padel_points", filter: `match_id=eq.${params.matchId}` },
        () => qc.invalidateQueries({ queryKey: ["padelMatch", params.matchId] })
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [params.matchId, qc]);
  const isOnline = useNetworkStore((s) => s.isOnline);
  const pendingCount = usePadelPendingCount(params.matchId);
  const addPoint = useAddPadelPoint(params.matchId);
  const deleteLastPoint = useDeleteLastPadelPoint(params.matchId);
  const completeMatch = useCompletePadelMatch();
  const syncTournamentResult = useSyncScorecardMatchResult();
  const [receivingSide, setReceivingSide] = useState<"RIGHT" | "LEFT">("RIGHT");
  const profile = useProfileStore((s) => s.profile);
  const [generatingReport, setGeneratingReport] = useState(false);

  const points = useMemo(() => {
    if (!match) return [];
    return [...match.padel_points].sort((a, b) => a.seq - b.seq).map(pointRowToEvent);
  }, [match]);

  const config: PadelMatchConfig | null = match
    ? {
        format: match.format as PadelMatchConfig["format"],
        deuceType: match.deuce_type as PadelMatchConfig["deuceType"],
        firstServerTeam: match.first_server_team as Team,
        firstServerPlayerIndex: match.first_server_player_index as 0 | 1,
        gamesPerSet: match.games_per_set,
      }
    : null;

  const state = useMemo(() => {
    if (!config) return null;
    return replayPadelMatch(points, config);
  }, [points, config]);

  // The moment the point log itself decides the match, persist that result
  // — nothing further for the scorer to confirm, unlike cricket where an
  // innings boundary needs an explicit "start 2nd innings"/"finish" step.
  useEffect(() => {
    if (!match || !state) return;
    if (state.isComplete && state.winner && match.status === "IN_PROGRESS" && !completeMatch.isPending) {
      const summary = matchResultSummary(match.team_a_name, match.team_b_name, state);
      completeMatch.mutate(
        { matchId: match.id, winnerTeam: state.winner, resultSummary: summary },
        {
          onSuccess: () => {
            // Best-effort — a sync failure (e.g. this wasn't actually a
            // tournament match) shouldn't block the host from seeing their
            // finished scorecard.
            syncTournamentResult.mutate({ sport: "padel", scorecardMatchId: match.id, teamAWon: state.winner === "A" });
          },
          onError: (err) => Alert.alert("Error", friendlyPadelError(err, "Could not save the match result.")),
        }
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match?.status, state?.isComplete, state?.winner]);

  useEffect(() => {
    setReceivingSide("RIGHT");
  }, [state?.currentGame.isDecisivePoint]);

  if (isLoading || !match || !state) {
    return (
      <View className="flex-1 items-center justify-center bg-surface">
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const handlePoint = (winner: Team) => {
    if (state.isComplete) return;
    const seq = points.length + 1;
    addPoint.mutate(
      { seq, winner },
      { onError: (err) => Alert.alert("Error", friendlyPadelError(err, "Could not record point.")) }
    );
  };

  const handleUndo = () => {
    if (points.length === 0) return;
    const last = points[points.length - 1];
    Alert.alert("Undo Last Point", "Remove the most recent point?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Undo",
        style: "destructive",
        onPress: () =>
          deleteLastPoint.mutate(last.seq, {
            onError: (err) => Alert.alert("Error", friendlyPadelError(err, "Could not undo.")),
          }),
      },
    ]);
  };

  const isDoubles = match.play_mode === "DOUBLES";
  const teamAPlayerNames = match.team_a_players.length > 0 ? match.team_a_players : ["Player A1", "Player A2"];
  const teamBPlayerNames = match.team_b_players.length > 0 ? match.team_b_players : ["Player B1", "Player B2"];
  const serverName = isDoubles
    ? state.server.team === "A"
      ? teamAPlayerNames[state.server.playerIndex] ?? teamAPlayerNames[0]
      : teamBPlayerNames[state.server.playerIndex] ?? teamBPlayerNames[0]
    : state.server.team === "A"
      ? match.team_a_name
      : match.team_b_name;
  const receiverNames = state.server.team === "A" ? teamBPlayerNames : teamAPlayerNames;
  const receivingLabel = isDoubles
    ? receiverNames.filter(Boolean).join(" / ")
    : state.server.team === "A"
      ? match.team_b_name
      : match.team_a_name;
  // The plain-number game score ("40 - 30") gets split into two colored
  // pills; DEUCE/ADVANTAGE/GOLDEN POINT/etc. stay as a single centered label.
  const plainScoreMatch = /^(\S+) - (\S+)$/.exec(state.currentGame.display);
  const plainScoreParts = plainScoreMatch ? ([plainScoreMatch[1], plainScoreMatch[2]] as const) : null;
  const padelBgImage = getSportImage("padel");

  const handleGenerateMatchReport = async () => {
    setGeneratingReport(true);
    try {
      const html = buildGenericMatchReportHtml({
        sportLabel: "Padel",
        teamAName: match.team_a_name,
        teamBName: match.team_b_name,
        finalScoreA: `${state.setsWonA} sets`,
        finalScoreB: `${state.setsWonB} sets`,
        resultSummary: match.result_summary,
        venue: match.venue,
        createdAt: match.created_at,
        playMode: match.play_mode === "DOUBLES" ? "Doubles" : "Singles",
        formatLabel: `${match.format === "BEST_OF_3" ? "Best of 3" : match.format} sets`,
        organiserName: profile?.full_name ?? "—",
        breakdownTitle: "Set-by-Set",
        breakdown: state.sets.map((set, i) => ({
          label: set.isMatchTiebreak ? "Match Tiebreak" : `Set ${i + 1}`,
          scoreA: formatSetScore(set, "A"),
          scoreB: formatSetScore(set, "B"),
        })),
        appName: "HitLit",
      });
      await generateAndShareMatchReport(html);
    } catch (err) {
      Alert.alert("Error", getFriendlyErrorMessage(err, "Could not generate the match report."));
    } finally {
      setGeneratingReport(false);
    }
  };

  if (state.isComplete && state.winner) {
    const winnerName = state.winner === "A" ? match.team_a_name : match.team_b_name;
    return (
      <View className="flex-1 bg-app">
        <BrandHeader style={{ paddingTop: insets.top + 16, paddingBottom: 14, marginBottom: 14 }}>
          <View className="flex-row items-center px-4 pb-3" style={{ gap: 6 }}>
            <BrandIconButton onPress={() => leaveScorecard()} />
            <View className="flex-1">
              <Text className="text-ink font-black" numberOfLines={1} style={{ fontSize: 23 }}>Match Complete</Text>
              <Text className="text-muted text-xs mt-0.5" numberOfLines={1}>Padel</Text>
            </View>
            <Pressable onPress={handleGenerateMatchReport} disabled={generatingReport}>
              <GradientFill className="flex-row items-center rounded-full px-4 py-2.5" style={{ gap: 6 }}>
                {generatingReport ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <>
                    <Ionicons name="document-text-outline" size={18} color="white" />
                    <Text className="text-jazba-white font-bold text-sm">Generate Match Report</Text>
                  </>
                )}
              </GradientFill>
            </Pressable>
          </View>
        </BrandHeader>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 0, paddingBottom: 40 }}>
          {/* Team crests + final score, with a winner ribbon */}
          <View className="bg-surface rounded-2xl mb-4 overflow-hidden" style={{ ...cardShadow, position: "relative" }}>
            <View
              style={{
                position: "absolute", top: 0, left: 0, width: 0, height: 0,
                borderTopWidth: 56, borderRightWidth: 56,
                borderTopColor: colors.primary, borderRightColor: "transparent",
              }}
            />
            <View
              style={{
                position: "absolute", top: 0, right: 0, width: 0, height: 0,
                borderTopWidth: 56, borderLeftWidth: 56,
                borderTopColor: "#2448D6", borderLeftColor: "transparent",
              }}
            />
            <View className="p-5 items-center">
              <View
                className="flex-row items-center rounded-full mb-4"
                style={{ gap: 6, paddingHorizontal: 14, paddingVertical: 6, backgroundColor: colors.primaryLight }}
              >
                <Ionicons name="trophy" size={15} color={colors.primaryDark} />
                <Text className="font-extrabold text-xs" style={{ color: colors.primaryDark, letterSpacing: 0.5 }}>
                  {winnerName.toUpperCase()} WINS
                </Text>
              </View>

              <View className="flex-row items-center justify-between w-full">
                <View className="items-center" style={{ width: 92 }}>
                  <TeamCrest color={colors.primary} icon="racquetball" />
                  <Text className="text-ink font-bold text-sm mt-2 text-center" numberOfLines={1}>{match.team_a_name}</Text>
                </View>

                <View className="items-center" style={{ flex: 1 }}>
                  <View className="flex-row items-center" style={{ gap: 16 }}>
                    <Text className="text-ink font-extrabold" style={{ fontSize: 42 }}>{state.setsWonA}</Text>
                    <Text className="text-muted font-bold" style={{ fontSize: 22 }}>-</Text>
                    <Text className="text-ink font-extrabold" style={{ fontSize: 42 }}>{state.setsWonB}</Text>
                  </View>
                  <View className="rounded-[10px] px-3 py-1 mt-2 bg-gray-100">
                    <Text className="text-muted" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase" }}>SETS</Text>
                  </View>
                </View>

                <View className="items-center" style={{ width: 92 }}>
                  <TeamCrest color="#2448D6" icon="racquetball" />
                  <Text className="text-ink font-bold text-sm mt-2 text-center" numberOfLines={1}>{match.team_b_name}</Text>
                </View>
              </View>
            </View>
          </View>

          {/* Per-set breakdown */}
          <View className="bg-surface rounded-2xl p-4 mb-4" style={{ ...cardShadow, gap: 8 }}>
            {state.sets.map((set, i) => (
              <View key={i} className="flex-row items-center justify-between bg-gray-50 rounded-xl px-4 py-2.5">
                <View className="flex-row items-center" style={{ gap: 8 }}>
                  <Ionicons name="time-outline" size={14} color={colors.muted} />
                  <Text className="text-muted text-xs font-bold" style={{ letterSpacing: 0.5 }}>
                    {set.isMatchTiebreak ? "MATCH TIEBREAK" : `SET ${i + 1}`}
                  </Text>
                </View>
                <Text className="text-ink font-bold text-sm">
                  {formatSetScore(set, "A")} - {formatSetScore(set, "B")}
                </Text>
              </View>
            ))}
          </View>

          <Pressable onPress={() => leaveScorecard()} style={primaryButtonShadow}>
            <LinearGradient
              colors={colors.sunset}
              locations={colors.sunsetLocations}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ borderRadius: 16, overflow: "hidden", flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 16 }}
            >
              <Ionicons name="arrow-back-circle-outline" size={18} color="white" style={{ marginRight: 8 }} />
              <Text className="text-jazba-white font-bold text-base">Back to Matches</Text>
            </LinearGradient>
          </Pressable>
        </ScrollView>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-app">
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 18, marginBottom: 16 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => leaveScorecard()} />
          <BrandHeaderTitle title="Padel" subtitle={`${match.team_a_name} vs ${match.team_b_name} · ${isDoubles ? "Doubles" : "Singles"}`} />
          <ScoringCodeBadge code={match.scoring_code} variant="dark" />
          <View className="flex-row items-center" style={{ gap: 5 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.blaze }} />
            <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 14, letterSpacing: 1.2, color: "#FF7A45" }}>LIVE</Text>
          </View>
        </View>
      </BrandHeader>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 0, paddingBottom: 40 }}>
        {(!isOnline || pendingCount > 0) && (
          <View
            className="flex-row items-center rounded-2xl px-3.5 py-2.5 mb-4"
            style={{ backgroundColor: isOnline ? colors.primaryLight : colors.warningLight, gap: 8 }}
          >
            <Ionicons
              name={isOnline ? "cloud-upload-outline" : "cloud-offline-outline"}
              size={16}
              color={isOnline ? colors.primaryDark : "#92400E"}
            />
            <Text className="flex-1 text-xs font-semibold" style={{ color: isOnline ? colors.primaryDark : "#92400E" }}>
              {isOnline
                ? `Syncing ${pendingCount} point${pendingCount === 1 ? "" : "s"}…`
                : pendingCount > 0
                  ? `Offline — ${pendingCount} point${pendingCount === 1 ? "" : "s"} saved, will sync when back online`
                  : "Offline — scoring is saved on this device and will sync when back online"}
            </Text>
          </View>
        )}

        {/* Team cards, with a "VS" badge overlapping both */}
        <View style={{ position: "relative", marginBottom: 16 }}>
          <View className="flex-row items-stretch" style={{ gap: 10 }}>
            <View
              className="flex-1 bg-app rounded-2xl overflow-hidden"
              style={{ ...cardShadow, borderWidth: 1, borderColor: colors.border, borderLeftWidth: 4, borderLeftColor: colors.primary }}
            >
              <View className="p-3">
                <Text className="text-ink font-extrabold text-base" numberOfLines={1}>{match.team_a_name}</Text>
                {isDoubles && (
                  <View style={{ gap: 6, marginTop: 8 }}>
                    {teamAPlayerNames.map((p, i) => (
                      <View key={i} className="flex-row items-center" style={{ gap: 6 }}>
                        <TeamPlayerAvatar name={p} color={colors.primaryDark} bg={colors.primaryLight} />
                        <Text className="text-ink text-xs font-medium flex-1" numberOfLines={1}>{p}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </View>

            <View
              className="flex-1 bg-app rounded-2xl overflow-hidden"
              style={{ ...cardShadow, borderWidth: 1, borderColor: colors.border, borderRightWidth: 4, borderRightColor: "#2448D6" }}
            >
              <View className="p-3" style={{ alignItems: "flex-end" }}>
                <Text className="text-ink font-extrabold text-base text-right" numberOfLines={1}>{match.team_b_name}</Text>
                {isDoubles && (
                  <View style={{ gap: 6, marginTop: 8, alignItems: "flex-end" }}>
                    {teamBPlayerNames.map((p, i) => (
                      <View key={i} className="flex-row items-center" style={{ gap: 6 }}>
                        <Text className="text-ink text-xs font-medium" numberOfLines={1}>{p}</Text>
                        <TeamPlayerAvatar name={p} color="#2448D6" bg="#E5EBFF" />
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </View>
          </View>

          <View
            className="items-center justify-center rounded-full bg-surface"
            style={{ position: "absolute", width: 40, height: 40, left: "50%", top: "50%", marginLeft: -20, marginTop: -20, ...cardShadow }}
          >
            <Text className="text-ink font-extrabold" style={{ fontSize: 12 }}>VS</Text>
          </View>
        </View>

        {/* Sets won */}
        <View className="bg-surface rounded-2xl p-4 mb-4 items-center" style={{ ...cardShadow, position: "relative", overflow: "hidden" }}>
          <DotGridCorner side="left" />
          <DotGridCorner side="right" />
          <View className="flex-row items-center mb-1" style={{ gap: 5 }}>
            <Ionicons name="trophy" size={14} color={colors.warning} />
            <Text className="text-muted text-xs font-bold" style={{ letterSpacing: 0.5 }}>SETS</Text>
          </View>
          <View className="flex-row items-center" style={{ gap: 24 }}>
            <Text className="text-ink font-extrabold" style={{ fontSize: 30 }}>{state.setsWonA}</Text>
            <Text className="text-muted font-bold" style={{ fontSize: 18 }}>-</Text>
            <Text className="text-ink font-extrabold" style={{ fontSize: 30 }}>{state.setsWonB}</Text>
          </View>
          <View className="rounded-full bg-gray-100 px-3 py-1 mt-2">
            <Text className="text-muted text-xs font-medium">
              First to {state.setsToWin} set{state.setsToWin === 1 ? "" : "s"}
            </Text>
          </View>
        </View>

        {/* Per-set score table */}
        <View className="bg-surface rounded-2xl p-4 mb-4" style={cardShadow}>
          <View className="flex-row items-center mb-2 pb-2" style={{ borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Text className="text-ink font-bold text-sm" style={{ flex: 1.4 }}>SET {state.sets.length}</Text>
            {state.sets.map((set, i) => (
              <Text key={i} className="text-muted text-xs font-semibold flex-1 text-center">
                {set.isMatchTiebreak ? "MTB" : i + 1}
              </Text>
            ))}
          </View>
          <View className="flex-row items-center mb-1.5">
            <View className="flex-row items-center" style={{ flex: 1.4, gap: 6 }}>
              <GradientFill style={{ width: 8, height: 8, borderRadius: 4 }} />
              <Text className="text-ink font-semibold text-sm flex-1" numberOfLines={1}>{match.team_a_name}</Text>
            </View>
            {state.sets.map((set, i) => (
              <Text key={i} className="text-ink font-bold text-sm flex-1 text-center">{formatSetScore(set, "A")}</Text>
            ))}
          </View>
          <View className="flex-row items-center">
            <View className="flex-row items-center" style={{ flex: 1.4, gap: 6 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: "#2448D6" }} />
              <Text className="text-ink font-semibold text-sm flex-1" numberOfLines={1}>{match.team_b_name}</Text>
            </View>
            {state.sets.map((set, i) => (
              <Text key={i} className="text-ink font-bold text-sm flex-1 text-center">{formatSetScore(set, "B")}</Text>
            ))}
          </View>
        </View>

        {/* Current game / tiebreak */}
        <View className="rounded-2xl mb-4 overflow-hidden" style={{ ...cardShadow, position: "relative" }}>
          {padelBgImage && (
            <>
              <Image source={padelBgImage} style={{ position: "absolute", width: "100%", height: "100%" }} resizeMode="cover" blurRadius={3} />
              <View style={{ position: "absolute", width: "100%", height: "100%", backgroundColor: "rgba(255,255,255,0.86)" }} />
            </>
          )}
          <View className="p-5 items-center">
            <Text className="text-muted text-xs font-bold mb-3" style={{ letterSpacing: 0.5 }}>
              {state.currentGame.isMatchTiebreak ? "MATCH TIEBREAK" : state.currentGame.isTiebreak ? "TIEBREAK" : "CURRENT GAME"}
            </Text>
            {state.currentGame.isTiebreak ? (
              <View className="flex-row items-center" style={{ gap: 20 }}>
                <ScorePill value={state.currentGame.pointsA} color={colors.primary} bg={colors.primaryLight} />
                <Text className="text-muted font-bold" style={{ fontSize: 20 }}>-</Text>
                <ScorePill value={state.currentGame.pointsB} color="#2448D6" bg="#E5EBFF" />
              </View>
            ) : plainScoreParts ? (
              <View className="flex-row items-center" style={{ gap: 16 }}>
                <ScorePill value={plainScoreParts[0]} color={colors.primary} bg={colors.primaryLight} />
                <Text className="text-muted font-bold" style={{ fontSize: 20 }}>-</Text>
                <ScorePill value={plainScoreParts[1]} color="#2448D6" bg="#E5EBFF" />
              </View>
            ) : ["DEUCE", "GOLDEN POINT", "STAR POINT"].includes(state.currentGame.display) ||
              state.currentGame.display.startsWith("ADVANTAGE") ? (
              <View className="items-center">
                {state.currentGame.display === "STAR POINT" && <Text style={{ fontSize: 22 }}>⭐</Text>}
                <Text className="font-extrabold text-center" style={{ fontSize: 22, color: colors.primaryDark }}>
                  {state.currentGame.display}
                </Text>
              </View>
            ) : (
              <Text className="text-ink font-extrabold" style={{ fontSize: 36 }}>{state.currentGame.display}</Text>
            )}

            {state.currentGame.isDecisivePoint && (
            <View className="mt-4 items-center">
              <Text className="text-muted text-xs font-semibold mb-2">
                {(state.server.team === "A" ? match.team_b_name : match.team_a_name)} receiving — choose side
              </Text>
              <View className="flex-row" style={{ gap: 8 }}>
                {(["RIGHT", "LEFT"] as const).map((side) => (
                  <Pressable key={side} onPress={() => setReceivingSide(side)}>
                    {receivingSide === side ? (
                      <GradientFill className="px-4 py-1.5 rounded-full">
                        <Text className="text-xs font-bold text-jazba-white">{side}</Text>
                      </GradientFill>
                    ) : (
                      <View className="px-4 py-1.5 rounded-full" style={{ backgroundColor: colors.surfaceOverlay }}>
                        <Text className="text-xs font-bold text-ink">{side}</Text>
                      </View>
                    )}
                  </Pressable>
                ))}
              </View>
            </View>
            )}
          </View>
        </View>

        {/* Server */}
        <View className="flex-row items-center bg-surface rounded-2xl px-4 py-3" style={{ ...cardShadow, gap: 8 }}>
          <GradientFill style={{ width: 8, height: 8, borderRadius: 4 }} />
          <Text className="text-ink text-sm flex-1" numberOfLines={1}>
            <Text className="" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 17.5, letterSpacing: 0.8, textTransform: "uppercase" }}>SERVER: </Text>
            {isDoubles ? `${serverName} (${state.server.team === "A" ? match.team_a_name : match.team_b_name})` : serverName}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={colors.muted} />
        </View>
        <Text className="text-muted text-xs text-center mb-4" style={{ marginTop: 4 }}>
          Receiving: {receivingLabel}
        </Text>

        {/* Point history */}
        {points.length > 0 && (
          <View className="bg-surface rounded-2xl p-4 mb-4" style={cardShadow}>
            <Text className="text-muted text-xs font-bold mb-2" style={{ letterSpacing: 0.5 }}>POINT HISTORY</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View className="flex-row" style={{ gap: 8 }}>
                {points.map((p, i) => (
                  <View
                    key={i}
                    className="items-center justify-center"
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 6,
                      backgroundColor: p.winner === "A" ? colors.primary : "#2F5BFF",
                    }}
                  >
                    {p.winner === "A" ? <SunsetBackdrop radius={6} /> : null}
                    <Text
                      className="font-bold text-xs"
                      style={{ color: p.winner === "A" ? colors.onPrimary : "#FFFFFF" }}
                    >
                      {p.winner}
                    </Text>
                  </View>
                ))}
              </View>
            </ScrollView>
            <View className="rounded-full bg-gray-100" style={{ height: 3, width: "40%", alignSelf: "center", marginTop: 12 }} />
          </View>
        )}

        {/* Scoring buttons — both dim and stop accepting taps the instant
            one is pressed, until that point is actually reflected in the
            total score, same as the cricket scorer's run buttons. Only the
            match's own creator sees these — everyone else (e.g. someone who
            opened this via "View Scoring") is watch-only. */}
        {isScorer && (
          <View style={{ gap: 10 }}>
            <View pointerEvents={addPoint.isPending ? "none" : "auto"} style={{ gap: 10 }}>
              <View className="flex-row" style={{ gap: 8 }}>
              {(["A", "B"] as const).map((team) => (
                <OnPrimaryContext.Provider key={team} value={team === "A"}>
                  <Pressable
                    onPress={() => handlePoint(team)}
                    className="flex-1 items-center justify-center"
                    style={{
                      height: 74,
                      borderRadius: 16,
                      backgroundColor: team === "A" ? colors.primary : "#2F5BFF",
                      shadowColor: team === "A" ? colors.primary : "#2F5BFF",
                      shadowOpacity: 0.35,
                      shadowRadius: 11,
                      shadowOffset: { width: 0, height: 8 },
                      elevation: 6,
                    }}
                  >
                    {team === "A" ? <SunsetBackdrop radius={16} /> : null}
                    <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 22, color: team === "A" ? colors.onPrimary : "#FFFFFF" }}>+ POINT</Text>
                    <Text numberOfLines={1} style={{ fontSize: 9.5, letterSpacing: 1.1, color: team === "A" ? colors.onPrimary : "rgba(255,255,255,0.85)", paddingHorizontal: 8 }} className="font-bold">
                      {(team === "A" ? match.team_a_name : match.team_b_name).toUpperCase()}
                    </Text>
                  </Pressable>
                </OnPrimaryContext.Provider>
              ))}
            </View>
            </View>

            <BrandButton kind="out" icon="arrow-undo-outline" label="Undo Last Point" onPress={handleUndo} disabled={points.length === 0 || deleteLastPoint.isPending} style={{ marginTop: 2 }} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}
