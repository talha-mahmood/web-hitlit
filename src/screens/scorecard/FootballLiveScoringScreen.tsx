import { useEffect, useMemo, useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { useQueryClient } from "@tanstack/react-query";
import { View, Text, Pressable, ScrollView, ActivityIndicator, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useAudioPlayer } from "expo-audio";
import { colors, cardShadow, primaryButtonShadow } from "../../constants/theme";
import TeamCrest from "../../components/TeamCrest";
import GradientFill, { SunsetBackdrop } from "../../components/GradientFill";
import { BrandButton, BrandNote } from "../../components/BrandForm";
import { OnPrimaryContext } from "../../lib/fontPolyfill";
import SelectMatchPlayerModal from "../../components/SelectMatchPlayerModal";
import {
  useFootballMatch,
  useAddFootballGoal,
  useDeleteLastFootballGoal,
  useAddPenaltyKick,
  useDeleteLastPenaltyKick,
  useStartRunningPeriod,
  useEndRunningPeriod,
  usePauseFootballMatch,
  useResumeFootballMatch,
  useStartPenalties,
  useCompleteFootballMatch,
  useFootballPendingCount,
} from "../../hooks/useFootball";
import { useNetworkStore } from "../../store/networkStore";
import { friendlyFootballError, goalRowToEvent, penaltyKickRowToEvent, type RunningPhase } from "../../lib/api/football";
import { useSyncScorecardMatchResult } from "../../hooks/useTournamentMatches";
import {
  computeElapsedSeconds,
  formatClock,
  formatGoalMinuteLabel,
  computeScoreSummary,
  computePenaltyShootoutState,
  matchResultSummary,
  phaseBoundarySeconds,
  type MatchTimestamps,
  type Phase,
  type Team,
  type GoalEvent,
} from "../../lib/footballScoring";
import type { ScorecardStackParamList } from "../../navigation/ScorecardStackNavigator";
import ScoringCodeBadge from "../../components/ScoringCodeBadge";
import { useAuthStore } from "../../store/authStore";
import { supabase } from "../../lib/supabase";
import { uniqueChannelName } from "../../lib/realtimeChannel";
import { useProfileStore } from "../../store/profileStore";
import { buildGenericMatchReportHtml } from "../../lib/matchReport/genericMatchReport";
import { generateAndShareMatchReport } from "../../lib/matchReport/pdfShare";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";

type Route = RouteProp<ScorecardStackParamList, "FootballLiveScoring">;
type Nav = NativeStackNavigationProp<ScorecardStackParamList, "FootballLiveScoring">;

const RUNNING_PHASES: Phase[] = ["FIRST_HALF", "SECOND_HALF", "EXTRA_TIME_FIRST", "EXTRA_TIME_SECOND"];

const PHASE_LABEL: Partial<Record<Phase, string>> = {
  FIRST_HALF: "1ST HALF",
  HALF_TIME: "HALF-TIME",
  SECOND_HALF: "2ND HALF",
  FULL_TIME: "FULL-TIME",
  EXTRA_TIME_FIRST: "EXTRA TIME — 1ST HALF",
  EXTRA_TIME_BREAK: "EXTRA TIME BREAK",
  EXTRA_TIME_SECOND: "EXTRA TIME — 2ND HALF",
  EXTRA_TIME_FULL_TIME: "EXTRA TIME — FULL-TIME",
  PENALTIES: "PENALTY SHOOTOUT",
};

// Timeline-style goal list — minute, a colored dot connected to the next
// one, a team-colored ball badge, and the team name. Shared between the
// live-scoring view and the Match Complete summary.
// Fixed-height once there are enough goals to need it — otherwise the list
// would keep growing and push the scoring buttons further down the page
// with every goal.
const GOAL_HISTORY_ROW_HEIGHT = 62;
const GOAL_HISTORY_MAX_VISIBLE_ROWS = 4;

function GoalHistoryCard({ goals, teamAName, teamBName }: { goals: GoalEvent[]; teamAName: string; teamBName: string }) {
  if (goals.length === 0) return null;
  const scrollable = goals.length > GOAL_HISTORY_MAX_VISIBLE_ROWS;
  return (
    <View className="bg-surface rounded-2xl p-4 mb-4" style={cardShadow}>
      <View
        className="flex-row items-center pb-3 mb-1"
        style={{ gap: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}
      >
        <View
          className="items-center justify-center rounded-full"
          style={{ width: 26, height: 26, backgroundColor: colors.primaryLight }}
        >
          <Ionicons name="football" size={14} color={colors.primaryDark} />
        </View>
        <Text className="text-ink font-extrabold text-sm" style={{ letterSpacing: 0.5 }}>GOAL HISTORY</Text>
      </View>
      <ScrollView
        style={scrollable ? { maxHeight: GOAL_HISTORY_ROW_HEIGHT * GOAL_HISTORY_MAX_VISIBLE_ROWS } : undefined}
        scrollEnabled={scrollable}
        nestedScrollEnabled
        showsVerticalScrollIndicator={scrollable}
      >
        {goals.map((g, i) => {
          const teamColor = g.team === "A" ? colors.primary : "#2448D6";
          const teamBg = g.team === "A" ? colors.primaryLight : "#E5EBFF";
          return (
            <View key={g.seq} className="flex-row items-start" style={{ paddingVertical: 8 }}>
              <Text className="text-muted text-xs font-semibold" style={{ width: 44, marginTop: 8 }}>
                {g.minuteLabel}
              </Text>
              <View className="items-center" style={{ width: 12, marginTop: 8 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: teamColor }} />
                {i < goals.length - 1 && <View style={{ width: 1, height: 26, backgroundColor: colors.border, marginTop: 4 }} />}
              </View>
              <View
                className="items-center justify-center rounded-full"
                style={{ width: 30, height: 30, backgroundColor: teamBg, marginLeft: 8 }}
              >
                <Ionicons name="football" size={14} color={teamColor} />
              </View>
              <View className="flex-1 ml-2">
                <Text className="text-ink font-bold text-sm" numberOfLines={1}>
                  {g.team === "A" ? teamAName : teamBName}
                </Text>
                <Text className="text-muted text-xs" numberOfLines={1}>{g.scorerName || "Goal"}</Text>
                {!!g.assistName && (
                  <Text className="text-xs" style={{ color: colors.primaryDark }} numberOfLines={1}>Assist: {g.assistName}</Text>
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

export default function FootballLiveScoringScreen() {
  const { params } = useRoute<Route>();
  const navigation = useNavigation<Nav>();
  // Goes back to wherever the scorer came from — the sport's match list in
  // the Scorecard tab, or a tournament's match list when started from
  // "Go To Scorecard" (that route doesn't exist in the other tab stacks).
  const leaveScorecard = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate("FootballHome"));
  const insets = useSafeAreaInsets();
  const { data: match, isLoading } = useFootballMatch(params.matchId);
  // Anyone with the match's scoring code can open this screen to watch
  // (e.g. via "View Scoring"), but only the match's own creator should be
  // able to actually add goals / undo / complete it.
  const currentUserId = useAuthStore((s) => s.session?.user.id);
  const isScorer = !!currentUserId && !!match && currentUserId === match.user_id;
  const qc = useQueryClient();

  // Live push for every viewer (not just the scorer) — a goal/penalty kick
  // the scorer just added, or a match-level change (clock, phase), lands
  // here instantly instead of needing a manual refresh. Same pattern
  // cricket's live scoring already uses.
  useEffect(() => {
    if (!params.matchId) return;
    const channel = supabase
      .channel(uniqueChannelName(`footballLiveScoring:${params.matchId}`))
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "football_matches", filter: `id=eq.${params.matchId}` },
        () => qc.invalidateQueries({ queryKey: ["footballMatch", params.matchId] })
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "football_goals", filter: `match_id=eq.${params.matchId}` },
        () => qc.invalidateQueries({ queryKey: ["footballMatch", params.matchId] })
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "football_penalty_kicks", filter: `match_id=eq.${params.matchId}` },
        () => qc.invalidateQueries({ queryKey: ["footballMatch", params.matchId] })
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [params.matchId, qc]);
  const isOnline = useNetworkStore((s) => s.isOnline);
  const pendingCount = useFootballPendingCount(params.matchId);
  const addGoal = useAddFootballGoal(params.matchId);
  const deleteLastGoal = useDeleteLastFootballGoal(params.matchId);
  const addPenaltyKick = useAddPenaltyKick(params.matchId);
  const deleteLastPenaltyKick = useDeleteLastPenaltyKick(params.matchId);
  const startRunningPeriod = useStartRunningPeriod(params.matchId);
  const endRunningPeriod = useEndRunningPeriod(params.matchId);
  const pauseMatch = usePauseFootballMatch(params.matchId);
  const resumeMatch = useResumeFootballMatch(params.matchId);
  const startPenalties = useStartPenalties(params.matchId);
  const completeMatch = useCompleteFootballMatch(params.matchId);
  const syncTournamentResult = useSyncScorecardMatchResult();
  const profile = useProfileStore((s) => s.profile);
  const [generatingReport, setGeneratingReport] = useState(false);
  // Which team's "Select a Player" sheet is open, if any — declared up here
  // (not down by handleGoalTap) so it's never skipped by the loading guard's
  // early return below, which would otherwise change the hook count between
  // renders. Scoring a goal is a two-step pick when the team has players
  // configured: who scored (goalPickerTeam), then who assisted
  // (assistPicker) — the assist step is always skippable since not every
  // goal has one (solo run, penalty, own goal, etc).
  const [goalPickerTeam, setGoalPickerTeam] = useState<Team | null>(null);
  const [assistPicker, setAssistPicker] = useState<{ team: Team; scorerName: string } | null>(null);

  const [now, setNow] = useState(Date.now());
  const ringPlayer = useAudioPlayer(require("../../../assets/sounds/half-time-ring.wav"));
  // Which running phase's "time's up" ring is currently active for — guards
  // against re-firing every second once the boundary is crossed, and also
  // drives the "End ..." button turning red while it rings.
  const [ringingPhase, setRingingPhase] = useState<Phase | null>(null);

  const phase = (match?.phase ?? "NOT_STARTED") as Phase;
  const isRunning = RUNNING_PHASES.includes(phase);

  const endCurrentPeriod = () => {
    if (phase === "FIRST_HALF") {
      endRunningPeriod.mutate(
        { endingPhase: "FIRST_HALF", addedMinutes: 0, resultingPhase: "HALF_TIME" },
        { onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not end the half.")) }
      );
    } else if (phase === "SECOND_HALF") {
      endRunningPeriod.mutate(
        { endingPhase: "SECOND_HALF", addedMinutes: 0, resultingPhase: "FULL_TIME" },
        { onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not end the half.")) }
      );
    } else if (phase === "EXTRA_TIME_FIRST") {
      endRunningPeriod.mutate(
        { endingPhase: "EXTRA_TIME_FIRST", addedMinutes: 0, resultingPhase: "EXTRA_TIME_BREAK" },
        { onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not end the period.")) }
      );
    } else if (phase === "EXTRA_TIME_SECOND") {
      endRunningPeriod.mutate(
        { endingPhase: "EXTRA_TIME_SECOND", addedMinutes: 0, resultingPhase: "EXTRA_TIME_FULL_TIME" },
        { onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not end the period.")) }
      );
    }
  };

  useEffect(() => {
    ringPlayer.loop = true;
  }, [ringPlayer]);

  useEffect(() => {
    if (!isRunning) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [isRunning]);

  const timestamps: MatchTimestamps | null = match
    ? {
        firstHalfKickoffAt: match.first_half_kickoff_at,
        firstHalfAddedMinutes: match.first_half_added_minutes,
        secondHalfKickoffAt: match.second_half_kickoff_at,
        secondHalfAddedMinutes: match.second_half_added_minutes,
        extraTimeFirstKickoffAt: match.extra_time_first_kickoff_at,
        extraTimeFirstAddedMinutes: match.extra_time_first_added_minutes,
        extraTimeSecondKickoffAt: match.extra_time_second_kickoff_at,
        extraTimeSecondAddedMinutes: match.extra_time_second_added_minutes,
      }
    : null;

  const matchConfig = {
    halfDurationMinutes: match?.half_duration_minutes ?? 45,
    extraTimePeriodMinutes: match?.extra_time_period_minutes ?? 15,
  };
  // While paused, freeze the clock at the instant it was stopped — reading
  // paused_at instead of the live-ticking `now` — rather than changing any
  // of the elapsed-time math itself.
  const pausedAtMs = match?.paused_at ? new Date(match.paused_at).getTime() : null;
  const isPaused = pausedAtMs !== null;
  const elapsedSeconds = timestamps ? computeElapsedSeconds(phase, timestamps, matchConfig, pausedAtMs ?? now) : 0;
  const clock = formatClock(elapsedSeconds);

  // The instant a running period reaches its scheduled length, ring
  // continuously and turn the "End ..." button red — the ring only stops
  // once the host taps that (now red) button, which immediately ends the
  // period. No popup: the button itself is the alert.
  const boundarySeconds = phaseBoundarySeconds(phase, matchConfig);
  const hasReachedScheduledEnd = isRunning && boundarySeconds !== undefined && elapsedSeconds >= boundarySeconds;
  const isRinging = ringingPhase === phase;
  useEffect(() => {
    if (!hasReachedScheduledEnd || ringingPhase === phase) return;
    setRingingPhase(phase);
    ringPlayer.play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasReachedScheduledEnd, phase]);

  const handleEndPeriodPress = () => {
    // Deliberately doesn't clear `ringingPhase` — that would flip
    // `isRinging` false immediately (before the mutation resolves and
    // `phase` actually changes), which would flash the Stop/Start Time
    // button back into view for a moment. Leaving it set means the End
    // button just stays up (dimmed via isPending) until the next phase's
    // screen replaces this whole block.
    ringPlayer.pause();
    endCurrentPeriod();
  };

  const goals = useMemo(() => {
    if (!match) return [];
    return [...match.football_goals].sort((a, b) => a.seq - b.seq).map(goalRowToEvent);
  }, [match]);

  const penaltyKicks = useMemo(() => {
    if (!match) return [];
    return [...match.football_penalty_kicks].sort((a, b) => a.seq - b.seq).map(penaltyKickRowToEvent);
  }, [match]);

  const wentToExtraTime = !!match?.extra_time_first_kickoff_at;
  const scoreSummary = useMemo(() => computeScoreSummary(goals, phase, wentToExtraTime), [goals, phase, wentToExtraTime]);
  const shootout = phase === "PENALTIES" || phase === "COMPLETE" ? computePenaltyShootoutState(penaltyKicks) : null;

  // The moment a shootout is decided, persist the final result — nothing
  // further for the scorer to confirm.
  useEffect(() => {
    if (!match || phase !== "PENALTIES" || !shootout?.isDecided || match.status !== "IN_PROGRESS" || completeMatch.isPending) return;
    const summary = matchResultSummary(match.team_a_name, match.team_b_name, scoreSummary, shootout);
    completeMatch.mutate(
      { winnerTeam: shootout.winner, isDraw: false, resultSummary: summary },
      {
        onSuccess: () => {
          syncTournamentResult.mutate({ sport: "football", scorecardMatchId: params.matchId, teamAWon: shootout.winner === "A" });
        },
        onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not save the match result.")),
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, shootout?.isDecided, match?.status]);

  if (isLoading || !match || !timestamps) {
    return (
      <View className="flex-1 items-center justify-center bg-surface">
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const handleToggleClock = () => {
    if (isPaused && pausedAtMs !== null) {
      const kickoffAt =
        phase === "FIRST_HALF"
          ? match.first_half_kickoff_at
          : phase === "SECOND_HALF"
            ? match.second_half_kickoff_at
            : phase === "EXTRA_TIME_FIRST"
              ? match.extra_time_first_kickoff_at
              : phase === "EXTRA_TIME_SECOND"
                ? match.extra_time_second_kickoff_at
                : null;
      if (!kickoffAt) return;
      const pausedDurationMs = Date.now() - pausedAtMs;
      const newKickoffAt = new Date(new Date(kickoffAt).getTime() + pausedDurationMs).toISOString();
      resumeMatch.mutate(
        { phase: phase as RunningPhase, newKickoffAt },
        { onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not start the clock.")) }
      );
    } else {
      pauseMatch.mutate(undefined, {
        onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not stop the clock.")),
      });
    }
  };

  const handleGoal = (team: Team, scorerName?: string | null, assistName?: string | null) => {
    if (!isRunning || isPaused || isRinging) return;
    const seq = goals.length + 1;
    const minuteLabel = formatGoalMinuteLabel(elapsedSeconds);
    addGoal.mutate(
      { seq, team, phase, minuteLabel, scorerName, assistName },
      { onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not record goal.")) }
    );
  };

  // Tapping a team's goal button opens "Select a Player" when that team has
  // players configured (see FootballNewMatchScreen's Add Players field) —
  // otherwise records the goal straight away, same as before that field
  // existed, so older/player-less matches keep working exactly as they did.
  const handleGoalTap = (team: Team) => {
    if (!isRunning || isPaused || isRinging) return;
    const players = team === "A" ? match.team_a_players : match.team_b_players;
    if (players.length > 0) {
      setGoalPickerTeam(team);
    } else {
      handleGoal(team, null, null);
    }
  };
  // Picking the scorer opens a second sheet for who assisted — skippable,
  // since not every goal has one (solo run, penalty, own goal, etc).
  const handleSelectGoalScorer = (playerName: string) => {
    if (!goalPickerTeam) return;
    setAssistPicker({ team: goalPickerTeam, scorerName: playerName });
    setGoalPickerTeam(null);
  };
  const handleSelectAssist = (playerName: string) => {
    if (!assistPicker) return;
    handleGoal(assistPicker.team, assistPicker.scorerName, playerName);
    setAssistPicker(null);
  };
  const handleSkipAssist = () => {
    if (!assistPicker) return;
    handleGoal(assistPicker.team, assistPicker.scorerName, null);
    setAssistPicker(null);
  };

  const handleUndo = () => {
    if (phase === "PENALTIES" && penaltyKicks.length > 0) {
      const last = penaltyKicks[penaltyKicks.length - 1];
      Alert.alert("Undo Last Kick", "Remove the most recent penalty kick?", [
        { text: "Cancel", style: "cancel" },
        {
          text: "Undo",
          style: "destructive",
          onPress: () =>
            deleteLastPenaltyKick.mutate(last.seq, {
              onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not undo.")),
            }),
        },
      ]);
      return;
    }
    if (goals.length === 0) return;
    const last = goals[goals.length - 1];
    Alert.alert("Undo Last Goal", "Remove the most recent goal?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Undo",
        style: "destructive",
        onPress: () =>
          deleteLastGoal.mutate(last.seq, {
            onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not undo.")),
          }),
      },
    ]);
  };

  const handleStartSecondHalf = () =>
    startRunningPeriod.mutate("SECOND_HALF", {
      onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not start the second half.")),
    });

  const handleStartExtraTime = () =>
    startRunningPeriod.mutate("EXTRA_TIME_FIRST", {
      onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not start extra time.")),
    });

  const handleStartExtraTimeSecond = () =>
    startRunningPeriod.mutate("EXTRA_TIME_SECOND", {
      onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not start extra time.")),
    });

  const handleStartPenalties = () =>
    startPenalties.mutate(undefined, {
      onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not start the shootout.")),
    });

  const handleFinishAsIs = () => {
    const { a, b } = scoreSummary.current;
    const isDraw = a === b;
    const winnerTeam = isDraw ? null : a > b ? "A" : "B";
    const summary = matchResultSummary(match.team_a_name, match.team_b_name, scoreSummary, null);
    completeMatch.mutate(
      { winnerTeam, isDraw, resultSummary: summary },
      {
        onSuccess: () => {
          syncTournamentResult.mutate({
            sport: "football",
            scorecardMatchId: params.matchId,
            teamAWon: isDraw ? null : winnerTeam === "A",
          });
        },
        onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not finish the match.")),
      }
    );
  };

  const handlePenaltyKick = (team: Team, scored: boolean) => {
    const seq = penaltyKicks.length + 1;
    addPenaltyKick.mutate(
      { seq, team, scored },
      { onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not record the kick.")) }
    );
  };

  // Match complete
  if (match.status === "COMPLETED") {
    const winnerName = match.winner_team === "A" ? match.team_a_name : match.winner_team === "B" ? match.team_b_name : null;
    const periodRows: { label: string; a: number; b: number }[] = [
      { label: "HALF-TIME", a: scoreSummary.halfTime.a, b: scoreSummary.halfTime.b },
      { label: "FULL-TIME", a: scoreSummary.fullTime.a, b: scoreSummary.fullTime.b },
      ...(scoreSummary.afterExtraTime ? [{ label: "EXTRA TIME", a: scoreSummary.afterExtraTime.a, b: scoreSummary.afterExtraTime.b }] : []),
      ...(shootout ? [{ label: "PENALTIES", a: shootout.scoreA, b: shootout.scoreB }] : []),
    ];

    const handleGenerateMatchReport = async () => {
      setGeneratingReport(true);
      try {
        const html = buildGenericMatchReportHtml({
          sportLabel: "Football",
          teamAName: match.team_a_name,
          teamBName: match.team_b_name,
          finalScoreA: `${scoreSummary.current.a} goals`,
          finalScoreB: `${scoreSummary.current.b} goals`,
          resultSummary: match.result_summary,
          venue: match.venue,
          createdAt: match.created_at,
          formatLabel: `${match.half_duration_minutes}-min halves`,
          organiserName: profile?.full_name ?? "—",
          breakdownTitle: "Period-by-Period",
          breakdown: periodRows.map((row) => ({ label: row.label, scoreA: String(row.a), scoreB: String(row.b) })),
          eventsTitle: "Goal History",
          events: goals.map((g) => ({
            time: g.minuteLabel,
            team: g.team,
            label: g.scorerName
              ? `Goal — ${g.scorerName}${g.assistName ? ` (Assist: ${g.assistName})` : ""}`
              : "Goal",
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
    return (
      <View className="flex-1 bg-app">
        <BrandHeader style={{ paddingTop: insets.top + 16, paddingBottom: 14, marginBottom: 14 }}>
          <View className="flex-row items-center px-4 pb-3" style={{ gap: 6 }}>
            <BrandIconButton onPress={() => leaveScorecard()} />
            <View className="flex-1">
              <Text className="text-ink font-black" numberOfLines={1} style={{ fontSize: 23 }}>Match Complete</Text>
              <Text className="text-muted text-xs mt-0.5" numberOfLines={1}>Football</Text>
            </View>
            <Pressable
              onPress={handleGenerateMatchReport}
              disabled={generatingReport}
            >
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
        <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 40 }}>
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
                <Ionicons name={winnerName ? "trophy" : "flag-outline"} size={15} color={colors.primaryDark} />
                <Text className="font-extrabold text-xs" style={{ color: colors.primaryDark, letterSpacing: 0.5 }}>
                  {winnerName ? `${winnerName.toUpperCase()} WINS` : "MATCH DRAWN"}
                </Text>
              </View>

              <View className="flex-row items-center justify-between w-full">
                <View className="items-center" style={{ width: 92 }}>
                  <TeamCrest color={colors.primary} />
                  <Text className="text-ink font-bold text-sm mt-2 text-center" numberOfLines={1}>{match.team_a_name}</Text>
                </View>

                <View className="items-center" style={{ flex: 1 }}>
                  <View className="flex-row items-center" style={{ gap: 16 }}>
                    <Text className="text-ink font-extrabold" style={{ fontSize: 42 }}>{scoreSummary.current.a}</Text>
                    <Text className="text-muted font-bold" style={{ fontSize: 22 }}>-</Text>
                    <Text className="text-ink font-extrabold" style={{ fontSize: 42 }}>{scoreSummary.current.b}</Text>
                  </View>
                  <View className="rounded-[10px] px-3 py-1 mt-2 bg-gray-100">
                    <Text className="text-muted" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase" }}>FULL-TIME</Text>
                  </View>
                </View>

                <View className="items-center" style={{ width: 92 }}>
                  <TeamCrest color="#2448D6" />
                  <Text className="text-ink font-bold text-sm mt-2 text-center" numberOfLines={1}>{match.team_b_name}</Text>
                </View>
              </View>
            </View>
          </View>

          {/* Period-by-period breakdown */}
          <View className="bg-surface rounded-2xl p-4 mb-4" style={{ ...cardShadow, gap: 8 }}>
            {periodRows.map((row) => (
              <View key={row.label} className="flex-row items-center justify-between bg-gray-50 rounded-xl px-4 py-2.5">
                <View className="flex-row items-center" style={{ gap: 8 }}>
                  <Ionicons name="time-outline" size={14} color={colors.muted} />
                  <Text className="text-muted text-xs font-bold" style={{ letterSpacing: 0.5 }}>{row.label}</Text>
                </View>
                <Text className="text-ink font-bold text-sm">{row.a} - {row.b}</Text>
              </View>
            ))}
          </View>

          <GoalHistoryCard goals={goals} teamAName={match.team_a_name} teamBName={match.team_b_name} />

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

  const scoreTile = (n: number, accent?: boolean) => (
    <View style={{ minWidth: 44, height: 56, borderRadius: 11, paddingHorizontal: 6, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.08)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" }}>
      <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 40, color: accent ? colors.blaze : "#FFFFFF" }}>{n}</Text>
    </View>
  );

  return (
    <View className="flex-1 bg-app">
      {/* Brandbook header: title, LIVE tag and the clock + score card. */}
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 18, marginBottom: 16 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => leaveScorecard()} />
          <BrandHeaderTitle title="Football" subtitle={`${match.team_a_name} vs ${match.team_b_name}`} />
          <ScoringCodeBadge code={match.scoring_code} variant="dark" />
          <View className="flex-row items-center" style={{ gap: 5 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.blaze }} />
            <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 14, letterSpacing: 1.2, color: "#FF7A45" }}>LIVE</Text>
          </View>
        </View>
        <View style={{ marginTop: 14, borderRadius: 16, padding: 14, backgroundColor: "rgba(11,11,20,0.55)", borderWidth: 1, borderColor: "rgba(255,255,255,0.1)" }}>
          <View className="flex-row items-center justify-between">
            <Text style={{ fontSize: 10.5, letterSpacing: 1.3, color: "rgba(255,255,255,0.7)" }} className="font-bold">{(PHASE_LABEL[phase] ?? phase).toUpperCase()}</Text>
            {isRinging ? (
              <View className="flex-row items-center" style={{ gap: 4 }}>
                <Ionicons name="notifications-outline" size={11} color="rgba(255,255,255,0.7)" />
                <Text style={{ fontSize: 10.5, letterSpacing: 1.3, color: "rgba(255,255,255,0.7)" }} className="font-bold">ALARM ON</Text>
              </View>
            ) : isPaused ? (
              <Text style={{ fontSize: 10.5, letterSpacing: 1.3, color: "rgba(255,255,255,0.7)" }} className="font-bold">PAUSED</Text>
            ) : null}
          </View>
          {isRunning && (
            <Text className="text-center" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 56, color: "#FFFFFF", marginTop: 4 }}>{clock}</Text>
          )}
          <View className="flex-row items-center" style={{ gap: 10, marginTop: isRunning ? 4 : 12 }}>
            <Text numberOfLines={1} style={{ flex: 1, fontFamily: "BarlowCondensed-BlackItalic", fontSize: 19, color: "#FFFFFF", textTransform: "uppercase" }}>{match.team_a_name}</Text>
            {scoreTile(scoreSummary.current.a)}
            <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 24, color: "rgba(255,255,255,0.35)" }}>-</Text>
            {scoreTile(scoreSummary.current.b, true)}
            <Text numberOfLines={1} style={{ flex: 1, textAlign: "right", fontFamily: "BarlowCondensed-BlackItalic", fontSize: 19, color: "#FFFFFF", textTransform: "uppercase" }}>{match.team_b_name}</Text>
          </View>
        </View>
      </BrandHeader>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 0, paddingBottom: 40 }}>
        {(!isOnline || pendingCount > 0) && (
          <BrandNote tone={isOnline ? "pri" : "blue"} icon={isOnline ? "cloud-upload-outline" : "cloud-offline-outline"}>
            {isOnline
              ? `Syncing ${pendingCount} event${pendingCount === 1 ? "" : "s"}…`
              : pendingCount > 0
                ? `Offline — ${pendingCount} event${pendingCount === 1 ? "" : "s"} saved, will sync when back online`
                : "Offline — goals are saved on this device and will sync when back online"}
          </BrandNote>
        )}

        {/* Half-time snapshot, once known */}
        {(phase === "SECOND_HALF" || phase === "FULL_TIME" || phase === "EXTRA_TIME_FIRST" || phase === "EXTRA_TIME_BREAK" || phase === "EXTRA_TIME_SECOND" || phase === "EXTRA_TIME_FULL_TIME" || phase === "PENALTIES") && (
          <View className="flex-row items-center justify-between bg-surface rounded-2xl px-4 py-3 mb-4" style={cardShadow}>
            <Text className="text-muted" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 15.5, letterSpacing: 0.8, textTransform: "uppercase" }}>HALF-TIME</Text>
            <Text className="text-ink font-bold text-sm">{scoreSummary.halfTime.a} - {scoreSummary.halfTime.b}</Text>
          </View>
        )}
        {phase === "PENALTIES" && (
          <View className="flex-row items-center justify-between bg-surface rounded-2xl px-4 py-3 mb-4" style={cardShadow}>
            <Text className="text-muted" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 15.5, letterSpacing: 0.8, textTransform: "uppercase" }}>PENALTY SHOOTOUT</Text>
            <Text className="text-ink font-bold text-sm">{shootout?.scoreA ?? 0} - {shootout?.scoreB ?? 0}</Text>
          </View>
        )}

        {/* Goal history */}
        {phase !== "PENALTIES" && (
          <GoalHistoryCard goals={goals} teamAName={match.team_a_name} teamBName={match.team_b_name} />
        )}

        {/* Penalty kick history */}
        {phase === "PENALTIES" && penaltyKicks.length > 0 && (
          <View className="bg-surface rounded-2xl p-4 mb-4" style={cardShadow}>
            <Text className="text-muted text-xs font-semibold mb-2">KICKS</Text>
            {penaltyKicks.map((k) => (
              <View key={k.seq} className="flex-row items-center justify-between mt-1">
                <Text className="text-ink text-sm">{k.team === "A" ? match.team_a_name : match.team_b_name}</Text>
                <Ionicons name={k.scored ? "checkmark-circle" : "close-circle"} size={18} color={k.scored ? colors.primary : colors.danger} />
              </View>
            ))}
          </View>
        )}

        {/* Phase-specific controls — only the match's own creator sees any
            of this; everyone else (e.g. someone who opened this via "View
            Scoring") is watch-only. */}
        {isScorer && (
        <>
        {isRunning && (
          <>
            {isRinging ? (
              <BrandButton
                kind="danf"
                icon="notifications-off"
                onPress={handleEndPeriodPress}
                disabled={endRunningPeriod.isPending}
                label={
                  phase === "FIRST_HALF" ? "End First Half"
                  : phase === "SECOND_HALF" ? "End Second Half"
                  : phase === "EXTRA_TIME_FIRST" ? "End Extra Time (1st Half)"
                  : "End Extra Time (2nd Half)"
                }
                style={{ marginBottom: 10 }}
              />
            ) : null}
            <View className="flex-row" style={{ gap: 8 }}>
              {!isRinging ? (
                <BrandButton
                  kind="out"
                  icon={isPaused ? "play-outline" : "time-outline"}
                  label={isPaused ? "Start Time" : "Stop Time"}
                  onPress={handleToggleClock}
                  disabled={pauseMatch.isPending || resumeMatch.isPending}
                  style={{ flex: 1 }}
                />
              ) : null}
              <BrandButton
                kind="out"
                icon="arrow-undo-outline"
                label="Undo Last Goal"
                onPress={handleUndo}
                disabled={goals.length === 0 || deleteLastGoal.isPending || isPaused || isRinging}
                style={{ flex: 1.2 }}
              />
            </View>
            <View
              className="flex-row"
              pointerEvents={addGoal.isPending || isPaused || isRinging ? "none" : "auto"}
              style={{ gap: 8, marginTop: 10, opacity: isPaused || isRinging ? 0.5 : 1 }}
            >
              {(["A", "B"] as const).map((team) => (
                <OnPrimaryContext.Provider key={team} value={team === "A"}>
                  <Pressable
                    onPress={() => handleGoalTap(team)}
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
                    <Ionicons name="football-outline" size={18} color={team === "A" ? colors.onPrimary : "#FFFFFF"} />
                    <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 22, color: team === "A" ? colors.onPrimary : "#FFFFFF" }}>GOAL</Text>
                    <Text numberOfLines={1} style={{ fontSize: 9.5, letterSpacing: 1.1, color: team === "A" ? colors.onPrimary : "rgba(255,255,255,0.85)", paddingHorizontal: 8 }} className="font-bold">
                      {(team === "A" ? match.team_a_name : match.team_b_name).toUpperCase()}
                    </Text>
                  </Pressable>
                </OnPrimaryContext.Provider>
              ))}
            </View>
            <View style={{ height: 12 }} />
          </>
        )}

        {phase === "HALF_TIME" && (
          <BrandButton label="Start Second Half" kind="soft" onPress={handleStartSecondHalf} loading={startRunningPeriod.isPending} />
        )}

        {phase === "FULL_TIME" && (
          <View style={{ gap: 10 }}>
            {scoreSummary.current.a === scoreSummary.current.b && match.requires_winner ? (
              <BrandButton label="Start Extra Time" kind="out" onPress={handleStartExtraTime} loading={startRunningPeriod.isPending} />
            ) : (
              <BrandButton label="Finish Match" kind="out" onPress={handleFinishAsIs} loading={completeMatch.isPending} />
            )}
          </View>
        )}

        {phase === "EXTRA_TIME_BREAK" && (
          <BrandButton label="Start Extra Time (2nd Half)" kind="out" onPress={handleStartExtraTimeSecond} loading={startRunningPeriod.isPending} />
        )}

        {phase === "EXTRA_TIME_FULL_TIME" && (
          <View style={{ gap: 10 }}>
            {scoreSummary.current.a === scoreSummary.current.b ? (
              <BrandButton label="Start Penalty Shootout" kind="out" onPress={handleStartPenalties} loading={startPenalties.isPending} />
            ) : (
              <BrandButton label="Finish Match" kind="out" onPress={handleFinishAsIs} loading={completeMatch.isPending} />
            )}
          </View>
        )}

        {phase === "PENALTIES" && (
          <>
            <View pointerEvents={addPenaltyKick.isPending ? "none" : "auto"} style={{ gap: 10 }}>
              <View style={{ gap: 8 }}>
                <Text className="text-ink font-semibold text-sm text-center">
                  Next kick: {penaltyKicks.length % 2 === 0 ? match.team_a_name : match.team_b_name}
                </Text>
                <View className="flex-row" style={{ gap: 10 }}>
                  <Pressable
                    onPress={() => handlePenaltyKick(penaltyKicks.length % 2 === 0 ? "A" : "B", true)}
                    style={addPenaltyKick.isPending ? undefined : primaryButtonShadow}
                    className="flex-1"
                  >
                    <GradientFill className="rounded-2xl py-4 items-center">
                      <Text className="text-jazba-white font-bold text-sm">Scored</Text>
                    </GradientFill>
                  </Pressable>
                  <Pressable
                    onPress={() => handlePenaltyKick(penaltyKicks.length % 2 === 0 ? "A" : "B", false)}
                    className="flex-1 rounded-2xl py-4 items-center"
                    style={{ backgroundColor: colors.danger, ...(addPenaltyKick.isPending ? undefined : primaryButtonShadow) }}
                  >
                    <Text className="text-jazba-white font-bold text-sm">Missed</Text>
                  </Pressable>
                </View>
              </View>
            </View>
            <Pressable
              onPress={handleUndo}
              disabled={penaltyKicks.length === 0 || deleteLastPenaltyKick.isPending}
              className="flex-row items-center justify-center rounded-2xl py-3 mt-3 border border-border"
              style={{ gap: 8, opacity: penaltyKicks.length === 0 ? 0.5 : 1 }}
            >
              <Ionicons name="arrow-undo-outline" size={16} color={colors.muted} />
              <Text className="text-muted text-sm font-semibold">Undo Last Kick</Text>
            </Pressable>
          </>
        )}
        </>
        )}
      </ScrollView>

      <SelectMatchPlayerModal
        visible={!!goalPickerTeam}
        onClose={() => setGoalPickerTeam(null)}
        teamName={goalPickerTeam === "A" ? match.team_a_name : match.team_b_name}
        players={goalPickerTeam === "A" ? match.team_a_players : goalPickerTeam === "B" ? match.team_b_players : []}
        onSelect={handleSelectGoalScorer}
      />

      <SelectMatchPlayerModal
        visible={!!assistPicker}
        onClose={() => setAssistPicker(null)}
        title="Assisted By"
        subtitle={assistPicker ? `Who set up ${assistPicker.scorerName}'s goal? (optional)` : ""}
        teamName={assistPicker?.team === "A" ? match.team_a_name : match.team_b_name}
        players={(assistPicker?.team === "A" ? match.team_a_players : assistPicker?.team === "B" ? match.team_b_players : []).filter(
          (p) => p !== assistPicker?.scorerName
        )}
        onSelect={handleSelectAssist}
        skipLabel="No Assist"
        onSkip={handleSkipAssist}
      />
    </View>
  );
}
