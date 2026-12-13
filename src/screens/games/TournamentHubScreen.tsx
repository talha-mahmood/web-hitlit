// Tournament Hub — the screen "Groups & Matches List"/"Matches List" on the
import { useDetailHeaderHeight, TOURNAMENT_DETAIL_IMAGE_RATIO } from "../../lib/detailHeader";
import { SunsetBackdrop } from "../../components/GradientFill";
// Tournament Details page (TournamentTeamsSection.tsx) opens into, replacing
// the old single-screen TournamentMatchesScreen with a tabbed hub modeled on
// a reference tournament app's HOME/TEAMS/MATCHES/POINTS/STATISTICS layout,
// per an explicit screenshot-matching request. Route name/params are
// unchanged ("TournamentMatches", { gameId }) — only the registered
// component changes (see the 4 stack navigators).
//
// Every existing host control (generate matches, assign scorer, schedule
// time/venue, manage groups/pools) is preserved exactly as it was, now
// living on this screen's extra "Dashboard" tab (TournamentDashboardTab,
// extracted unchanged from TournamentMatchesScreen.tsx — see that file). The
// five new tabs are read-only/presentational: they call the same data hooks
// the Dashboard tab already uses, plus the new useTournamentCricketStats,
// and reuse the Dashboard tab's own display building blocks (StatusPill,
// TeamIdentityIcon, MatchRunRates, MatchNetRunRates, formatMatchSchedule,
// StandingsPanel, LinkedMatchScoreDetails) rather than re-deriving score/
// status logic — so there is no new mutation/write path anywhere in this
// file.
//
// Per the user's explicit answer when asked, this screen's own chrome (the
// plain underlined tab strip, card colors) copies the reference screenshots'
// look directly rather than this app's usual GradientFill-pill tab style —
// a deliberate one-off exception to this project's normal "new screens must
// match the existing design system" rule. Text/background roles still use
// this app's theme tokens (colors.surface/colors.ink/colors.muted, which
// render white/near-black/gray in light mode — the mode the screenshots are
// in) rather than literal hex, purely so the screen stays readable in dark
// mode too; nothing about the visual result in light mode changes.
import BrandHeader from "../../components/BrandHeader";
import PaymentSection from "../../components/PaymentSection";
import PaymentStar from "../../components/PaymentStar";
import LifecycleStatusPill from "../../components/LifecycleStatusPill";
import RenameTeamModal from "../../components/RenameTeamModal";
import { usePaymentStatusMap } from "../../hooks/usePaymentReceipts";
import { useUpdateTeamName } from "../../hooks/useTournamentTeams";
import { teamCaptainUserId } from "../../lib/api/tournamentTeams";
import { BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandGameTile } from "../../components/BrandSportVisual";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { View, Text, Pressable, ScrollView, ActivityIndicator, Modal, TextInput, Alert } from "react-native";
import { buildGameShareUrl, shareWithLink } from "../../lib/shareLinks";
import * as Clipboard from "expo-clipboard";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import {
  useGameDetail,
  useFavoriteGameIds,
  useToggleFavoriteGame,
  useUpdateGame,
  useCancelGame,
  useApprovePlayer,
  useRejectPlayer,
  useAddManualGamePlayer,
} from "../../hooks/useGames";
import { useCreateGameInvite } from "../../hooks/useInvites";
import { useSendGameSquadInvite, useGameSquadInvitesForGame } from "../../hooks/useSquadTeamFill";
import LocationChoiceModal, { type LocationChoiceResult } from "../../components/LocationChoiceModal";
import InviteUsersModal from "../../components/InviteUsersModal";
import AddManualMemberModal from "../../components/AddManualMemberModal";
import InviteSquadModal from "../../components/InviteSquadModal";
import { PillRow } from "../../components/GameFormControls";
import { SkeletonDetailHeader } from "../../components/Skeleton";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { canHostDeleteGame } from "../../lib/gameDeletion";
import { useGameChatUnreadCount } from "../../hooks/useGameMessages";
import { useTournamentTeams } from "../../hooks/useTournamentTeams";
import { useTournamentMatches, useTournamentNRR, useTournamentMatchNRREntries, useLiveCricketMatches } from "../../hooks/useTournamentMatches";
import { aggregateNRRForMatches } from "../../lib/api/tournamentMatches";
import { isGameCompleted, gameLifecycle } from "../../lib/api/games";
import { useTournamentPools } from "../../hooks/useTournamentPools";
import { useTournamentCricketStats } from "../../hooks/useTournamentCricketStats";
import type { TournamentPlayerRow } from "../../lib/tournamentCricketStats";
import { useAuthStore } from "../../store/authStore";
import { colors, cardShadow } from "../../constants/theme";
import GradientFill from "../../components/GradientFill";
import { getSportIcon } from "../../lib/sportIcons";
import { GAME_SKILL_COLORS, GENDER_COLORS } from "../../lib/badgeColors";
import { addMinutesWithOverflow, addDays, diffMinutes, dailyHoursForWindow } from "../../lib/gameFormHelpers";
import SelectTimeRangeModal from "../../components/SelectTimeRangeModal";
import CalendarPickerModal from "../../components/CalendarPickerModal";
import { toLocalDateStr } from "../../lib/gameFormHelpers";
import EditDescriptionModal from "../../components/EditDescriptionModal";
import type { Database } from "../../types/database.types";
import { isCricketFamily } from "../../lib/api/sports";
import { soloAwareTeamName, type TournamentMatch, type SquadVisual } from "../../lib/api/tournamentMatches";
import { LinkedMatchScoreDetails } from "../../components/MatchScoreDetails";
import GeneratedEntityVisual from "../../components/GeneratedEntityVisual";
import { TeamRatingWrap, PlayerRatingWrap } from "../../components/RatingBadge";
import ChatIcon from "../../components/ChatIcon";
import TournamentTeamsSection, { HeadToHeadMatchCard } from "./TournamentTeamsSection";
import ScoreThisMatchButton from "../../components/ScoreThisMatchButton";
import { useScoreMatchAction } from "../../hooks/useScoreMatchAction";
import {
  TournamentDashboardTab,
  TournamentScoringTab,
  StatusPill,
  TeamIdentityIcon,
  MatchRunRates,
  MatchNetRunRates,
  StandingsPanel,
  formatMatchSchedule,
  computePointsSections,
} from "./TournamentMatchesScreen";
import type { GamesStackParamList } from "../../navigation/GamesStackNavigator";
import { usesTournamentJoinFlow } from "../../lib/gameJoinMode";

type Route = RouteProp<GamesStackParamList, "TournamentMatches">;
type Nav = NativeStackNavigationProp<GamesStackParamList, "TournamentMatches">;

const HUB_TABS = ["HOME", "JOIN", "MANAGE", "TEAMS", "MATCHES", "POINTS", "STATISTICS"] as const;
type HubTab = (typeof HUB_TABS)[number];

// ── shared pieces ───────────────────────────────────────────────────────────

// "MANAGE" is only the host/co-hosts' own tab (host controls — for a real
// tournament: groups, add match, assign scorer, schedule time/venue, see
// TournamentDashboardTab; for a regular team-based game: Cancel/Book Venue
// and the legacy invite controls, see GameManageTab). A tournament's
// non-host still sees the same tab slot labeled "SCORING" instead, leading
// to TournamentScoringTab — a non-host member has no setup controls to use
// there, just live/completed scorecards to watch or, if the host picked
// them as a match's scorer, to actually score. A regular game has no such
// non-host content for this slot, so its tab list omits MANAGE entirely
// for non-hosts instead of relabeling it (see visibleTabs below).
function hubTabLabel(t: HubTab, isHost: boolean, isTournament: boolean): string {
  if (t === "MANAGE" && !isHost && isTournament) return "SCORING";
  if (t === "MATCHES" && !isTournament) return "MATCH";
  return t;
}

function HubTabBar({
  tabs,
  active,
  onChange,
  isHost,
  isTournament,
}: {
  tabs: readonly HubTab[];
  active: HubTab;
  onChange: (t: HubTab) => void;
  isHost: boolean;
  isTournament: boolean;
}) {
  // Brandbook: tabs sit inside the dark header — faded white labels, the
  // active one white with a Blaze underline.
  return (
    <View style={{ marginTop: 8, marginHorizontal: -16, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)" }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 18 }}>
        {tabs.map((t) => {
          const isActive = t === active;
          return (
            <Pressable key={t} onPress={() => onChange(t)} style={{ paddingTop: 10 }}>
              <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 15, color: isActive ? "#FFFFFF" : "rgba(255,255,255,0.5)", letterSpacing: 1.4, textTransform: "uppercase" }}>
                {hubTabLabel(t, isHost, isTournament)}
              </Text>
              <View style={{ height: 3, marginTop: 8, borderRadius: 2, backgroundColor: isActive ? colors.blaze : "transparent" }} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

// Loading/empty placeholder shared by every tab while the tournament's core
// data (game/teams/matches) is still loading.
function HubLoading() {
  return (
    <View className="flex-1 items-center justify-center" style={{ backgroundColor: colors.surface }}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

function EmptyNote({ text }: { text: string }) {
  return (
    <View className="items-center px-6" style={{ paddingTop: 48 }}>
      <Text className="text-center" style={{ color: colors.muted, fontSize: 13 }}>{text}</Text>
    </View>
  );
}

// A match card used by both the Home tab's "Recent Matches" carousel and the
// Matches tab's full list — composed entirely from pieces the Dashboard tab
// already exports (StatusPill/TeamIdentityIcon/MatchRunRates/
// MatchNetRunRates/formatMatchSchedule/LinkedMatchScoreDetails), so none of
// the score/status logic is re-derived here.
function HubMatchCard({
  match,
  groupLabel,
  nrrByTeam,
  liveCricketMatchIds,
  onPress,
  onScore,
  style,
}: {
  match: TournamentMatch;
  groupLabel: string;
  nrrByTeam?: Map<string, number>;
  liveCricketMatchIds: Set<string>;
  onPress: () => void;
  // Only for the match's assigned scorer — "Score this Match".
  onScore?: () => void;
  style?: object;
}) {
  const teamAName = match.team_a?.name ?? "TBD";
  const teamBName = match.team_b?.name ?? "Bye";
  const isLive = !!match.cricket_match_id && liveCricketMatchIds.has(match.cricket_match_id);
  const isCompleted = match.status === "COMPLETED";

  return (
    <Pressable
      onPress={onPress}
      style={[{ backgroundColor: colors.background, borderRadius: 18, padding: 14, ...cardShadow }, style]}
    >
      <View className="flex-row items-center justify-between mb-2">
        <Text style={{ fontSize: 11, fontWeight: "700", color: colors.muted, letterSpacing: 0.2, flexShrink: 1 }} numberOfLines={1}>
          {groupLabel.toUpperCase()}{match.scheduled_at ? ` · ${formatMatchSchedule(match.scheduled_at)}` : ""}
        </Text>
        <StatusPill completed={isCompleted} live={isLive} />
      </View>
      <View className="flex-row items-center mb-2" style={{ gap: 10 }}>
        <TeamIdentityIcon team={match.team_a} size={30} />
        <Text className="flex-1 font-bold" style={{ color: colors.ink, fontSize: 14 }} numberOfLines={1}>{teamAName}</Text>
      </View>
      <View className="flex-row items-center" style={{ gap: 10 }}>
        <TeamIdentityIcon team={match.team_b} size={30} />
        <Text className="flex-1 font-bold" style={{ color: colors.ink, fontSize: 14 }} numberOfLines={1}>{teamBName}</Text>
      </View>
      {isCompleted ? (
        <>
          {match.cricket_match_id && !match.manual_score && (
            <MatchNetRunRates
              teamAId={match.team_a?.id}
              teamBId={match.team_b?.id}
              teamAName={teamAName}
              teamBName={teamBName}
              nrrByTeam={nrrByTeam}
            />
          )}
          {match.is_draw ? (
            <Text className="font-semibold mt-1.5" style={{ color: colors.primaryDark, fontSize: 12 }}>Draw</Text>
          ) : match.winner_team ? (
            <Text className="font-semibold mt-1.5" style={{ color: colors.primaryDark, fontSize: 12 }}>{match.winner_team.name} won</Text>
          ) : null}
        </>
      ) : (
        match.cricket_match_id && !match.manual_score && <MatchRunRates cricketMatchId={match.cricket_match_id} />
      )}
      <LinkedMatchScoreDetails match={match} />
      {onScore && !isCompleted ? (
        <View style={{ marginTop: 12 }}>
          <ScoreThisMatchButton onPress={onScore} compact />
        </View>
      ) : null}
    </Pressable>
  );
}

const VS_LOGO = 76;
const VS_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const VS_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "Tue 15 Dec 2026" and "9:00 AM" from a match's scheduled time (device's
// local time, same as formatMatchSchedule).
function vsMatchDate(iso: string | null): string {
  if (!iso) return "Date not set";
  const d = new Date(iso);
  return `${VS_WEEKDAYS[d.getDay()]} ${d.getDate()} ${VS_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
function vsMatchTime(iso: string | null): string {
  if (!iso) return "Time not set";
  const d = new Date(iso);
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function VsMatchSide({ team, name }: { team: TournamentMatch["team_a"]; name: string }) {
  return (
    <View className="flex-1 items-center" style={{ gap: 8 }}>
      {team ? (
        <TeamRatingWrap
          teamName={team.squad?.kind === "team" ? team.squad.name : null}
          sportName={team.squad?.sport ?? null}
          size={VS_LOGO}
        >
          <View style={{ ...cardShadow, width: VS_LOGO, height: VS_LOGO, borderRadius: VS_LOGO / 2, backgroundColor: colors.surface, overflow: "hidden" }}>
            <TeamIdentityIcon team={team} size={VS_LOGO} showRating={false} />
          </View>
        </TeamRatingWrap>
      ) : (
        // No team decided for this side yet.
        <View
          className="items-center justify-center"
          style={{ width: VS_LOGO, height: VS_LOGO, borderRadius: VS_LOGO / 2, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.border, backgroundColor: colors.background }}
        >
          <Ionicons name="add" size={30} color={colors.muted} />
        </View>
      )}
      <Text className="font-bold text-center" style={{ color: colors.ink, fontSize: 15, lineHeight: 19 }} numberOfLines={1}>
        {name}
      </Text>
    </View>
  );
}

// Matches tab card: stage/group title with the match status pill, Team A
// VS Team B logos + names, venue, date | time, then the game's team size and
// sport. Result, run rates and score details stay below, same as before.
function MatchVsCard({
  match,
  groupLabel,
  summary,
  nrrByTeam,
  liveCricketMatchIds,
  onPress,
  onScore,
}: {
  match: TournamentMatch;
  groupLabel: string;
  summary: string;
  nrrByTeam?: Map<string, number>;
  liveCricketMatchIds: Set<string>;
  onPress: () => void;
  // Only for the match's assigned scorer — "Score this Match".
  onScore?: () => void;
}) {
  const teamAName = match.team_a?.name ?? "TBD";
  const teamBName = match.team_b?.name ?? "Bye";
  const isLive = !!match.cricket_match_id && liveCricketMatchIds.has(match.cricket_match_id);
  const isCompleted = match.status === "COMPLETED";
  const pillLabel = isCompleted ? "Completed" : isLive ? "Live" : "Upcoming";
  const pillColor = isCompleted ? colors.primaryDark : isLive ? "#DC2626" : "#2F5BFF";
  const pillBg = isCompleted ? colors.primaryLight : isLive ? colors.dangerLight : colors.infoLight;
  const cell = { paddingBottom: 5, borderBottomWidth: 1, borderBottomColor: colors.border };
  const infoText = { color: colors.ink, fontSize: 13.5, lineHeight: 18 };

  return (
    <Pressable
      onPress={onPress}
      style={{ ...cardShadow, backgroundColor: colors.surface, borderRadius: 22, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 14 }}
    >
      <View className="flex-row items-center justify-between" style={{ gap: 10 }}>
        <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 24, color: colors.ink, letterSpacing: 0.3, flexShrink: 1 }} numberOfLines={1}>
          {groupLabel.toUpperCase()}
        </Text>
        <View style={{ height: 34, paddingHorizontal: 14, borderRadius: 12, backgroundColor: pillBg, justifyContent: "center" }}>
          <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 16, letterSpacing: 0.6, textTransform: "uppercase", color: pillColor }}>
            {pillLabel}
          </Text>
        </View>
      </View>

      <View className="flex-row" style={{ gap: 12, marginTop: 10 }}>
        <VsMatchSide team={match.team_a} name={teamAName} />
        <View className="items-center justify-center" style={{ height: VS_LOGO }}>
          <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 22, color: colors.muted, letterSpacing: 0.5 }}>VS</Text>
        </View>
        <VsMatchSide team={match.team_b} name={teamBName} />
      </View>

      <View style={[cell, { marginTop: 8 }]}>
        <Text className="text-center" style={infoText} numberOfLines={1}>
          {match.venue_name || "Venue not set"}
        </Text>
      </View>

      <View className="flex-row" style={{ gap: 14, marginTop: 8 }}>
        <View className="flex-1" style={cell}>
          <Text className="text-center" style={infoText} numberOfLines={1}>{vsMatchDate(match.scheduled_at)}</Text>
        </View>
        <View className="flex-1" style={cell}>
          <Text className="text-center" style={infoText} numberOfLines={1}>{vsMatchTime(match.scheduled_at)}</Text>
        </View>
      </View>

      {summary ? (
        <Text className="text-center" style={[infoText, { marginTop: 8 }]} numberOfLines={1}>
          {summary}
        </Text>
      ) : null}

      {isCompleted ? (
        <>
          {match.cricket_match_id && !match.manual_score && (
            <MatchNetRunRates
              teamAId={match.team_a?.id}
              teamBId={match.team_b?.id}
              teamAName={teamAName}
              teamBName={teamBName}
              nrrByTeam={nrrByTeam}
            />
          )}
          {match.is_draw ? (
            <Text className="font-semibold mt-1.5 text-center" style={{ color: colors.primaryDark, fontSize: 13 }}>Draw</Text>
          ) : match.winner_team ? (
            <Text className="font-semibold mt-1.5 text-center" style={{ color: colors.primaryDark, fontSize: 13 }}>{match.winner_team.name} won</Text>
          ) : null}
        </>
      ) : (
        match.cricket_match_id && !match.manual_score && <MatchRunRates cricketMatchId={match.cricket_match_id} />
      )}
      <LinkedMatchScoreDetails match={match} />
      {onScore && !isCompleted ? (
        <View style={{ marginTop: 12 }}>
          <ScoreThisMatchButton onPress={onScore} />
        </View>
      ) : null}
    </Pressable>
  );
}

// Shared by every tab that needs the tournament's core data — one hook call
// each, same as TournamentDashboardTab already does, so every tab stays
// perfectly in sync off the same cached queries.
function useHubCore(gameId: string) {
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: game, isLoading: gameLoading } = useGameDetail(gameId);
  const { data: teamsData, isLoading: teamsLoading } = useTournamentTeams(gameId);
  const { data: matches, isLoading: matchesLoading } = useTournamentMatches(gameId);
  const { data: nrrByTeam } = useTournamentNRR(gameId, matches);
  const { data: pools } = useTournamentPools(gameId);
  const linkedCricketMatchIds = (matches ?? []).filter((m) => m.cricket_match_id).map((m) => m.cricket_match_id as string);
  const { data: liveCricketMatchesRaw } = useLiveCricketMatches(linkedCricketMatchIds);
  const completedCricketMatchIds = new Set(
    (matches ?? []).filter((m) => m.status === "COMPLETED" && m.cricket_match_id).map((m) => m.cricket_match_id as string)
  );
  const liveCricketMatchIds = new Set(
    (liveCricketMatchesRaw ?? []).filter((lm) => !completedCricketMatchIds.has(lm.id)).map((lm) => lm.id)
  );
  // Just enough to render the Home tab's hero + teams row — game/teams were
  // very likely already fetched moments ago by the Game Details page this
  // screen was opened from (same query keys), so this resolves instantly
  // from React Query's cache instead of waiting on a fresh network round
  // trip. Matches/stats-dependent sections (Recent Matches, Top Players,
  // Boundaries) aren't gated on this — they just render once `matches`
  // itself arrives, same "cards first, real data fills in after" pattern
  // ProfileScreen already uses.
  const coreLoading = gameLoading || teamsLoading || !game;
  // The full gate — Matches/Points/Statistics tabs have nothing meaningful
  // to show without match data, so they still wait for everything.
  const isLoading = coreLoading || matchesLoading;
  const isCricketSport = isCricketFamily(game?.sports?.name ?? "");

  return {
    userId,
    game,
    teamsData,
    matches: matches ?? [],
    nrrByTeam,
    pools: pools ?? [],
    liveCricketMatchIds,
    coreLoading,
    isLoading,
    isCricketSport,
  };
}

function groupLabelForMatch(match: TournamentMatch, poolsById: Map<string, { name: string }>): string {
  if (match.pool_id) return poolsById.get(match.pool_id)?.name ?? "Group";
  if (match.manual_stage_name) return match.manual_stage_name;
  return `Round ${match.round}`;
}

// The viewer is this match's assigned scorer and it isn't finished — their
// match card shows "Score this Match".
function isMyMatchToScore(match: TournamentMatch, userId: string | undefined | null): boolean {
  return !!userId && match.scorer_user_id === userId && match.status !== "COMPLETED" && !!match.team_a && !!match.team_b;
}

function useMatchPress(gameId: string, isCricketSport: boolean) {
  const navigation = useNavigation<Nav>();
  return (match: TournamentMatch) => {
    if (isCricketSport && match.cricket_match_id) {
      navigation.navigate("LiveScoring", { matchId: match.cricket_match_id });
    }
  };
}

// ── HOME ─────────────────────────────────────────────────────────────────────

function TournamentHomeTab({ gameId }: { gameId: string }) {
  const navigation = useNavigation<Nav>();
  const core = useHubCore(gameId);
  const userId = core.userId;
  const { data: favoriteIds } = useFavoriteGameIds(userId);
  const toggleFavorite = useToggleFavoriteGame();
  const { data: stats } = useTournamentCricketStats(gameId, core.matches);
  const handleMatchPress = useMatchPress(gameId, core.isCricketSport);
  const scoreMatch = useScoreMatchAction(gameId);
  const [codeCopied, setCodeCopied] = useState(false);
  const updateGame = useUpdateGame();
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [timePickerVisible, setTimePickerVisible] = useState(false);
  // Editing the date: a game picks one date; a tournament picks its Start
  // Date, then its End Date.
  const [dateStep, setDateStep] = useState<"start" | "end" | null>(null);
  const [draftStartDate, setDraftStartDate] = useState<string | null>(null);
  const [descriptionVisible, setDescriptionVisible] = useState(false);
  const [levelPickerVisible, setLevelPickerVisible] = useState(false);
  const [genderPickerVisible, setGenderPickerVisible] = useState(false);
  const [renamingTeam, setRenamingTeam] = useState<{ id: string; name: string } | null>(null);
  const updateTeamName = useUpdateTeamName(gameId);
  const paymentStatuses = usePaymentStatusMap("game", gameId);

  // Only waits on the game itself, not teams — when it arrived via a
  // seeded placeholder (see toPlaceholderGameDetail) this renders the hero
  // instantly instead of a skeleton. Otherwise (no seed, e.g. a deep link)
  // show the same shimmering card skeleton ProfileScreen/SquadDetailScreen/
  // GameDetailScreen use instead of a bare spinner — approvedTeams below
  // already falls back to [] while teams are loading.
  if (!core.game) {
    return (
      <View className="flex-1 bg-app px-4 pt-4">
        <SkeletonDetailHeader />
      </View>
    );
  }
  const { game } = core;

  // Same host/co-host check the top-level screen uses to gate the
  // Manage/Scoring tab split — only a host can fill in "Set Location"/"Set
  // Season" (everyone else just sees the same placeholder text, inert).
  //
  // Once every match of this game/tournament has been scored the details
  // are locked — the host sees them read-only, exactly like a member does.
  const allMatchesScored = core.matches.length > 0 && core.matches.every((m) => m.status === "COMPLETED");
  const isHost = !!userId && (game.creator_id === userId || (game.co_host_ids ?? []).includes(userId)) && !allMatchesScored;
  // The time is locked as soon as scoring has started on any match — a
  // scorecard was opened for it, or a result was entered (a bye, which is
  // auto-completed with no opponent, doesn't count).
  const scoringStarted = core.matches.some(
    (m) =>
      !!(m.cricket_match_id || m.padel_match_id || m.tennis_match_id || m.badminton_match_id || m.pickleball_match_id || m.table_tennis_match_id || m.football_match_id) ||
      !!m.manual_score ||
      (m.status === "COMPLETED" && !!m.team_b_id)
  );
  const canEditTime = isHost && !scoringStarted;

  const buildUpdateBase = () => ({
    gameId: game.id,
    title: game.title,
    venueId: game.venue_id,
    customVenueName: game.custom_venue_name,
    gameDate: game.game_date,
    startTime: game.start_time,
    endTime: game.end_time,
    maxPlayers: game.max_players,
    skillLevel: game.skill_level,
    visibility: game.visibility,
    gender: game.gender,
    description: game.description ?? "",
    entryFee: game.entry_fee,
    numberOfTeams: game.number_of_teams,
    playersPerTeam: game.players_per_team,
    endDate: game.end_date,
  });

  const handleConfirmLocation = (result: LocationChoiceResult) => {
    updateGame.mutate({
      ...buildUpdateBase(),
      venueId: result.kind === "venue" ? result.venueId : null,
      customVenueName: result.kind === "manual" ? result.name : null,
      customVenueLat: result.kind === "manual" ? result.lat : null,
      customVenueLng: result.kind === "manual" ? result.lng : null,
    });
  };

  const handleSaveTime = (startTime: string, endTime: string) => {
    // The wheel picker now collects a real End Time directly, so it's
    // always saved as-is — no more forcing a multi-day event's end_time to
    // 23:59:59 and discarding whatever the host actually picked. Only the
    // overall end_date needs figuring out: a tournament already spanning
    // several calendar days (end_date set at creation) keeps that last
    // day; a single-day one only moves to the next day if the picked
    // Start→End window itself crosses midnight.
    const dailyHours = dailyHoursForWindow(startTime, endTime);
    const dayEnd = addMinutesWithOverflow(startTime, diffMinutes(startTime, endTime));
    const isMultiDay = !!game.end_date && game.end_date !== game.game_date;
    const endDateValue = isMultiDay ? game.end_date : dayEnd.daysOverflow > 0 ? addDays(game.game_date, dayEnd.daysOverflow) : null;
    updateGame.mutate({
      ...buildUpdateBase(),
      startTime: `${startTime}:00`,
      endTime: `${endTime}:00`,
      endDate: endDateValue,
      dailyHours,
    });
    setTimePickerVisible(false);
  };

  // Same end-date rule as handleSaveTime above: a multi-day tournament keeps
  // its own End Date; a single day only runs into the next day if the
  // Start→End time window crosses midnight.
  const saveDates = (startDate: string, pickedEndDate: string | null) => {
    const startHm = (game.start_time ?? "09:00").slice(0, 5);
    const endHm = (game.end_time ?? "10:00").slice(0, 5);
    const dayEnd = addMinutesWithOverflow(startHm, diffMinutes(startHm, endHm));
    const isMultiDay = !!pickedEndDate && pickedEndDate !== startDate;
    const endDateValue = isMultiDay ? pickedEndDate : dayEnd.daysOverflow > 0 ? addDays(startDate, dayEnd.daysOverflow) : null;
    updateGame.mutate(
      { ...buildUpdateBase(), gameDate: startDate, endDate: endDateValue },
      { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not save the date.")) }
    );
  };

  const handleSaveLevel = (level: Database["public"]["Enums"]["game_skill_level_type"]) => {
    updateGame.mutate({ ...buildUpdateBase(), skillLevel: level });
    setLevelPickerVisible(false);
  };

  const handleSaveGender = (gender: Database["public"]["Enums"]["game_gender_type"]) => {
    updateGame.mutate({ ...buildUpdateBase(), gender });
    setGenderPickerVisible(false);
  };

  const isFavorite = !!favoriteIds?.has(gameId);
  const sportIconInfo = game.sports?.name ? getSportIcon(game.sports.name) : null;
  const poolsById = new Map(core.pools.map((p) => [p.id, { name: p.name }]));
  const dateRange =
    game.end_date && game.end_date !== game.game_date
      ? `${formatDateOnly(game.game_date)} – ${formatDateOnly(game.end_date)}`
      : formatDateOnly(game.game_date);
  const locationLine = game.venues?.name ?? game.custom_venue_name ?? null;
  // daily_hours stays null until a host actually goes through "Select
  // Time" — the simplified Create Tournament popup never collects a real
  // daily time, just a silent default, so there's no real value to show
  // here until the host deliberately sets one.
  const timeNotSet = game.daily_hours == null;
  const timeLine = `${formatTime(game.game_date, game.start_time)} – ${formatTime(game.game_date, game.end_time)}`;
  const skillLabel = !game.skill_level ? (isHost ? "Select Level" : "Any Level") : game.skill_level === "BEGINNER" ? "Beginner" : game.skill_level === "INTERMEDIATE" ? "Intermediate" : game.skill_level === "ADVANCED" ? "Advanced" : "Pro";
  const skillPillColor = game.skill_level ? GAME_SKILL_COLORS[game.skill_level] : isHost ? colors.primary : colors.muted;
  // "mixed" is the create popup's own silent default (it never offers a
  // gender choice) — same "never actually chosen yet" reasoning as above.
  const genderLabel = game.gender === "male" ? "Male Only" : game.gender === "female" ? "Female Only" : isHost ? "Select Gender" : "Everyone";
  const genderPillColor = game.gender === "male" ? GENDER_COLORS.male : game.gender === "female" ? GENDER_COLORS.female : isHost ? colors.primary : colors.muted;
  // Same status GameDetailScreen's own hero banner shows for this tournament
  // — kept in sync here too, not just on its detail page.
  const isCancelled = game.status === "CANCELLED";
  const hasEnded = new Date(`${game.end_date ?? game.game_date}T${game.end_time}+05:00`).getTime() < Date.now();

  const approvedTeams = (core.teamsData ?? []).filter((t) => t.status !== "REJECTED");
  // Tournaments (and games created "as a Team"): the entry fee is per team,
  // paid by each team's captain.
  const isTournamentGame = usesTournamentJoinFlow(game);
  // Star on a team: its captain's receipt (tournament) — in a game, every
  // player pays for themselves, so a team is starred only once all of its
  // joined players were approved (green) or any was rejected (red).
  const teamPaymentStatus = (t: (typeof approvedTeams)[number]) => {
    if (isTournamentGame) {
      const c = teamCaptainUserId(t);
      return c ? paymentStatuses.get(c) : undefined;
    }
    const ids = t.tournament_team_members.filter((m) => m.status === "JOINED" && m.user_id).map((m) => m.user_id as string);
    if (ids.length === 0) return undefined;
    const st = ids.map((id) => paymentStatuses.get(id));
    if (st.some((x) => x === "rejected")) return "rejected" as const;
    return st.every((x) => x === "approved") ? ("approved" as const) : undefined;
  };
  const teamCaptains = new Map<string, string>();
  approvedTeams.forEach((t) => {
    const c = teamCaptainUserId(t);
    if (c && !teamCaptains.has(c)) teamCaptains.set(c, t.name);
  });
  // Matches the viewer has been made the scorer of (not finished yet) are
  // listed first, so their "Score this Match" button is right here.
  const recentMatches = core.matches
    .filter((m) => m.status === "COMPLETED" || !!m.cricket_match_id || isMyMatchToScore(m, userId))
    .slice()
    .sort(
      (a, b) =>
        Number(isMyMatchToScore(b, userId)) - Number(isMyMatchToScore(a, userId)) ||
        new Date(b.updated_at ?? b.created_at).getTime() - new Date(a.updated_at ?? a.created_at).getTime()
    )
    .slice(0, 8);

  const players = stats?.players ?? [];
  const topRunScorer = [...players].sort((a, b) => b.batting.runs - a.batting.runs)[0];
  const topWicketTaker = [...players].sort((a, b) => b.bowling.wickets - a.bowling.wickets)[0];
  const totalSixes = players.reduce((s, p) => s + p.batting.sixes, 0);
  const totalFours = players.reduce((s, p) => s + p.batting.fours, 0);

  const handleShare = () => {
    shareWithLink(buildGameShareUrl(game.id), `${game.title}${locationLine ? ` at ${locationLine}` : ""} — ${dateRange}`);
  };

  // The viewer's own team/game membership — re-checks their payment
  // receipt access the moment they join, leave or get approved.
  const paymentViewerKey = [
    ...(core.teamsData ?? []).flatMap((t) =>
      t.tournament_team_members.filter((m) => m.user_id === userId).map((m) => `${t.id}:${m.status}`)
    ),
    ...(game.game_players ?? []).filter((p) => p.user_id === userId).map((p) => p.status),
  ].join("|");

  const handleCopyCode = async () => {
    if (!game.game_code) return;
    await Clipboard.setStringAsync(game.game_code);
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 1500);
  };

  return (
    <>
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ paddingBottom: 40 }}>

      <View className="px-4 pt-4">
        <View className="flex-row items-start justify-between">
          <View className="flex-1 pr-3">
            <Text className="font-extrabold" style={{ color: colors.ink, fontSize: 19 }} numberOfLines={2}>{game.title}</Text>
            {/* Host-only placeholder — a member sees nothing at all for a
                field the host hasn't set yet, not even "Set Location". */}
            {(locationLine || isHost) && (
              <Pressable disabled={!isHost} onPress={() => setLocationModalVisible(true)} className="self-start">
                <Text className="mt-1" style={{ color: locationLine ? colors.muted : colors.primary, fontSize: 13 }} numberOfLines={1}>
                  {locationLine ?? "Set Location"}
                </Text>
              </Pressable>
            )}
            {/* Editable exactly as long as the time is (host, until scoring
                starts) — orange while it can still be changed. */}
            <Pressable disabled={!canEditTime} onPress={() => setDateStep("start")} className="self-start">
              <Text className="mt-0.5" style={{ color: canEditTime ? colors.primary : colors.muted, fontSize: 13 }}>{dateRange}</Text>
            </Pressable>
            {!!game.game_code && (
              <View className="flex-row items-center mt-0.5" style={{ gap: 6 }}>
                <Text style={{ color: colors.muted, fontSize: 12 }}>{game.game_type === "TOURNAMENT" ? "Tour ID" : "Game ID"}: {game.game_code}</Text>
                <Pressable
                  onPress={handleCopyCode}
                  hitSlop={8}
                  className="flex-row items-center px-2 py-1 rounded-lg bg-surface"
                  style={{ gap: 4, borderWidth: 1, borderColor: colors.border }}
                >
                  <Ionicons name={codeCopied ? "checkmark" : "copy-outline"} size={12} color={codeCopied ? colors.primary : colors.muted} />
                  <Text className={`text-xs font-medium ${codeCopied ? "text-primary" : "text-muted"}`}>{codeCopied ? "Copied" : "Copy"}</Text>
                </Pressable>
              </View>
            )}
            {(!timeNotSet || canEditTime) && (
              <Pressable
                disabled={!canEditTime}
                onPress={() => setTimePickerVisible(true)}
                className="self-start"
              >
                {/* Orange while the host can still change it (tap to edit). */}
                <Text className="mt-0.5" style={{ color: timeNotSet || canEditTime ? colors.primary : colors.muted, fontSize: 13 }}>
                  {timeNotSet ? "Select Time" : timeLine}
                </Text>
              </Pressable>
            )}
            <View className="flex-row flex-wrap mt-2" style={{ gap: 8 }}>
              <LifecycleStatusPill status={gameLifecycle(game)} />
              {(!!game.skill_level || isHost) && (
                <Pressable disabled={!isHost} onPress={() => setLevelPickerVisible(true)} style={{ backgroundColor: skillPillColor, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                  <Text className="font-bold" style={{ color: "white", fontSize: 11 }}>{skillLabel}</Text>
                </Pressable>
              )}
              {(game.gender !== "mixed" || isHost) && (
                <Pressable disabled={!isHost} onPress={() => setGenderPickerVisible(true)} style={{ backgroundColor: genderPillColor, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                  <Text className="font-bold" style={{ color: "white", fontSize: 11 }}>{genderLabel}</Text>
                </Pressable>
              )}
              {game.entry_fee > 0 && (
                <View style={{ backgroundColor: colors.background, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                  <Text className="font-bold" style={{ color: colors.ink, fontSize: 11 }}>Entry Fee ₹{game.entry_fee} / team</Text>
                </View>
              )}
            </View>
          </View>
          <View className="items-center" style={{ gap: 10 }}>
            <View className="flex-row" style={{ gap: 10 }}>
              <Pressable
                onPress={() => userId && toggleFavorite.mutate({ gameId, isFavorite: !isFavorite })}
                className="items-center justify-center rounded-full"
                style={{ width: 36, height: 36, backgroundColor: colors.surfaceRaised, ...cardShadow }}
              >
                <Ionicons name={isFavorite ? "heart" : "heart-outline"} size={17} color={isFavorite ? colors.danger : colors.ink} />
              </Pressable>
              <Pressable
                onPress={handleShare}
                accessibilityRole="button"
                accessibilityLabel="Share"
                className="flex-row items-center justify-center rounded-full overflow-hidden"
                style={{ height: 36, paddingHorizontal: 14, gap: 6, backgroundColor: colors.blaze, ...cardShadow }}
              >
                <SunsetBackdrop radius={18} />
                <Ionicons name="share-social" size={16} color={colors.onPrimary} />
                <Text className="font-extrabold" style={{ fontSize: 13, color: colors.onPrimary }}>Share</Text>
              </Pressable>
            </View>
            <View className="flex-row" style={{ gap: 4 }}>
              <Text style={{ fontSize: 11, fontWeight: "700", color: colors.muted }}>{isFavorite ? "Following" : "Follow"}</Text>
            </View>
            {sportIconInfo && (
              <View className="items-center justify-center rounded-full" style={{ width: 32, height: 32, backgroundColor: sportIconInfo.bg }}>
                <MaterialCommunityIcons name={sportIconInfo.icon} size={16} color={sportIconInfo.fg} />
              </View>
            )}
          </View>
        </View>
      </View>

      {/* Payment details + receipts (only when the host added payment details). */}
      <PaymentSection
        entityType="game"
        entityId={game.id}
        viewerKey={paymentViewerKey}
        teamCaptains={isTournamentGame ? teamCaptains : undefined}
        style={{ marginTop: 16 }}
      />

      {/* Host-only placeholder, same as "Select Time" above — a member
          sees nothing until the host has actually written one. */}
      {(!!game.description || isHost) && (
        <>
          <View className="h-px mt-4" style={{ backgroundColor: colors.border }} />
          <Pressable disabled={!isHost} onPress={() => setDescriptionVisible(true)} className="px-4 pt-4">
            <View className="flex-row items-center" style={{ gap: 6 }}>
              <Text className="flex-1" style={{ fontSize: 12, fontWeight: "700", color: colors.muted, letterSpacing: 0.3 }}>ABOUT</Text>
              {isHost && !!game.description ? <Ionicons name="create-outline" size={15} color={colors.primary} /> : null}
            </View>
            {game.description ? (
              <Text className="mt-1.5" style={{ color: colors.ink, fontSize: 13, lineHeight: 19 }}>{game.description}</Text>
            ) : (
              <Text className="mt-1.5" style={{ color: colors.primary, fontSize: 13 }}>Add Description</Text>
            )}
          </Pressable>
        </>
      )}

      {approvedTeams.length > 0 && (
        <>
          <View className="h-px mt-4" style={{ backgroundColor: colors.border }} />
          <View className="px-4 pt-4">
            <Text style={{ fontSize: 12, fontWeight: "700", color: colors.muted, letterSpacing: 0.3 }}>TEAMS</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 18, paddingTop: 10 }}>
              {approvedTeams.map((t) => (
                <Pressable
                  key={t.id}
                  onPress={() =>
                    t.squad
                      ? navigation.navigate("SquadDetail", { squadId: t.squad.id })
                      : navigation.navigate("TournamentTeamDetail", { gameId, teamId: t.id })
                  }
                  className="items-center"
                  style={{ width: 72 }}
                >
                  <View>
                    <TeamVisual team={{ id: t.id, name: t.name, squad: t.squad }} size={56} />
                    <PaymentStar status={teamPaymentStatus(t)} size={13} />
                  </View>
                  <View className="flex-row items-center justify-center mt-1.5" style={{ gap: 3 }}>
                    <Text className="text-center font-bold flex-shrink" style={{ color: colors.ink, fontSize: 11 }} numberOfLines={2}>
                      {t.name}
                    </Text>
                    {isHost ? (
                      <Pressable onPress={() => setRenamingTeam({ id: t.id, name: t.name })} hitSlop={8} accessibilityLabel={`Rename ${t.name}`}>
                        <Ionicons name="pencil" size={12} color={colors.primary} />
                      </Pressable>
                    ) : null}
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </>
      )}

      {(topRunScorer || topWicketTaker) && (
        <>
          <View className="h-px mt-4" style={{ backgroundColor: colors.border }} />
          <View className="px-4 pt-4">
            <Text style={{ fontSize: 12, fontWeight: "700", color: colors.muted, letterSpacing: 0.3 }}>TOP PLAYERS</Text>
            <View className="flex-row mt-3" style={{ gap: 12 }}>
              <TopPlayerCell label="Most Runs" row={topRunScorer} value={topRunScorer ? `${topRunScorer.batting.runs}` : "—"} />
              <TopPlayerCell label="Most Wickets" row={topWicketTaker} value={topWicketTaker ? `${topWicketTaker.bowling.wickets}` : "—"} />
            </View>
          </View>
        </>
      )}

      {(totalSixes > 0 || totalFours > 0) && (
        <>
          <View className="h-px mt-4" style={{ backgroundColor: colors.border }} />
          <View className="px-4 pt-4">
            <Text style={{ fontSize: 12, fontWeight: "700", color: colors.muted, letterSpacing: 0.3 }}>TOURNAMENT BOUNDARIES</Text>
            <View className="flex-row mt-3" style={{ gap: 12 }}>
              <BoundaryCell label="Sixes" value={totalSixes} />
              <BoundaryCell label="Fours" value={totalFours} />
            </View>
          </View>
        </>
      )}

      {recentMatches.length > 0 && (
        <>
          <View className="h-px mt-4" style={{ backgroundColor: colors.border }} />
          <View className="pt-4">
            <Text className="px-4" style={{ fontSize: 12, fontWeight: "700", color: colors.muted, letterSpacing: 0.3 }}>RECENT MATCHES</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingTop: 10 }}>
              {recentMatches.map((m) => (
                <HubMatchCard
                  key={m.id}
                  match={m}
                  groupLabel={groupLabelForMatch(m, poolsById)}
                  nrrByTeam={core.nrrByTeam}
                  liveCricketMatchIds={core.liveCricketMatchIds}
                  onPress={() => handleMatchPress(m)}
                  onScore={isMyMatchToScore(m, userId) ? () => scoreMatch(m) : undefined}
                  style={{ width: 280 }}
                />
              ))}
            </ScrollView>
          </View>
        </>
      )}
    </ScrollView>

    {isHost && (
      <RenameTeamModal
        visible={!!renamingTeam}
        initialName={renamingTeam?.name ?? ""}
        onClose={() => setRenamingTeam(null)}
        onSubmit={(name) =>
          renamingTeam &&
          updateTeamName.mutate(
            { teamId: renamingTeam.id, name },
            {
              onSuccess: () => setRenamingTeam(null),
              onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not rename team.")),
            }
          )
        }
        submitting={updateTeamName.isPending}
      />
    )}

    <LocationChoiceModal
      visible={locationModalVisible}
      onClose={() => setLocationModalVisible(false)}
      sportId={game.sport_id}
      onConfirm={handleConfirmLocation}
    />

    <CalendarPickerModal
      visible={dateStep === "start"}
      onClose={() => setDateStep(null)}
      value={game.game_date}
      title={game.game_type === "TOURNAMENT" ? "Select Start Date" : "Select Date"}
      minDateIso={toLocalDateStr(new Date())}
      onConfirm={(iso) => {
        if (game.game_type === "TOURNAMENT") {
          setDraftStartDate(iso);
          // Let the Start Date sheet finish closing first — iOS won't open
          // a second modal while one is still dismissing.
          setDateStep(null);
          setTimeout(() => setDateStep("end"), 400);
        } else {
          setDateStep(null);
          saveDates(iso, null);
        }
      }}
    />
    <CalendarPickerModal
      visible={dateStep === "end"}
      onClose={() => setDateStep(null)}
      value={game.end_date && draftStartDate && game.end_date >= draftStartDate ? game.end_date : draftStartDate}
      title="Select End Date"
      minDateIso={draftStartDate}
      onConfirm={(iso) => {
        setDateStep(null);
        if (draftStartDate) saveDates(draftStartDate, iso);
      }}
    />

    <SelectTimeRangeModal
      visible={timePickerVisible}
      onClose={() => setTimePickerVisible(false)}
      initialStartTime={game.start_time}
      initialEndTime={game.end_time}
      description={`Set your ${game.game_type === "TOURNAMENT" ? "tournament's" : "game's"} start time and end time.`}
      submitting={updateGame.isPending}
      onConfirm={handleSaveTime}
    />

    <EditDescriptionModal
      visible={descriptionVisible}
      onClose={() => setDescriptionVisible(false)}
      initialDescription={game.description ?? ""}
      description={`Tell players what this ${game.game_type === "TOURNAMENT" ? "tournament" : "game"} is about — meeting point, rules, prizes, etc.`}
      submitting={updateGame.isPending}
      onConfirm={(description) =>
        updateGame.mutate(
          { ...buildUpdateBase(), description },
          {
            onSuccess: () => setDescriptionVisible(false),
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not save the description.")),
          },
        )
      }
    />

    <Modal visible={levelPickerVisible} animationType="fade" transparent onRequestClose={() => setLevelPickerVisible(false)}>
      <View className="flex-1 items-center justify-center px-6" style={{ backgroundColor: "rgba(0,0,0,0.45)" }}>
        <View className="w-full rounded-3xl p-5" style={{ backgroundColor: colors.surface, maxWidth: 380, ...cardShadow }}>
          <Text className="font-extrabold mb-3" style={{ color: colors.ink, fontSize: 18 }}>Select Level</Text>
          <PillRow
            options={[
              { label: "Beginner", value: "BEGINNER" },
              { label: "Intermediate", value: "INTERMEDIATE" },
              { label: "Advanced", value: "ADVANCED" },
              { label: "Pro", value: "PRO" },
            ]}
            value={game.skill_level}
            onChange={handleSaveLevel}
          />
          <Pressable onPress={() => setLevelPickerVisible(false)} hitSlop={8} className="self-end mt-4">
            <Text className="font-bold text-sm" style={{ color: colors.muted }}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>

    <Modal visible={genderPickerVisible} animationType="fade" transparent onRequestClose={() => setGenderPickerVisible(false)}>
      <View className="flex-1 items-center justify-center px-6" style={{ backgroundColor: "rgba(0,0,0,0.45)" }}>
        <View className="w-full rounded-3xl p-5" style={{ backgroundColor: colors.surface, maxWidth: 380, ...cardShadow }}>
          <Text className="font-extrabold mb-3" style={{ color: colors.ink, fontSize: 18 }}>Select Gender</Text>
          <PillRow
            options={[
              { label: "Everyone", value: "mixed" },
              { label: "Male Only", value: "male" },
              { label: "Female Only", value: "female" },
            ]}
            value={game.gender}
            onChange={handleSaveGender}
          />
          <Pressable onPress={() => setGenderPickerVisible(false)} hitSlop={8} className="self-end mt-4">
            <Text className="font-bold text-sm" style={{ color: colors.muted }}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
    </>
  );
}

function displayTeamName(t: { name: string; tournament_team_members: { status: string; profiles: { full_name: string | null } | null }[] }): string {
  return soloAwareTeamName(t.name, t.tournament_team_members.map((m) => ({ status: m.status, full_name: m.profiles?.full_name })));
}

// Same visual TeamIdentityIcon renders, minus its own built-in Pressable —
// used where the team icon sits inside a bigger Pressable of our own (whole
// team row/cell navigates, not just the icon), so there's no nested tap target.
function TeamVisual({ team, size }: { team: { id: string; name: string; squad: SquadVisual | null }; size: number }) {
  if (!team.squad) return <GeneratedEntityVisual id={team.id} name={team.name} kind="team" size={size} />;
  const image = (
    <GeneratedEntityVisual id={team.squad.id} name={team.squad.name} sport={team.squad.sport} kind={team.squad.kind} imageUrl={team.squad.imageUrl} size={size} />
  );
  return team.squad.kind === "team" ? (
    <TeamRatingWrap teamName={team.squad.name} sportName={team.squad.sport} size={size}>
      {image}
    </TeamRatingWrap>
  ) : (
    image
  );
}

function formatDateOnly(iso: string): string {
  return new Date(iso).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });
}

// start_time is a TIME column ('HH:MM:SS'), combine with game_date for display.
function formatTime(dateStr: string, timeStr: string): string {
  return new Date(`${dateStr}T${timeStr}+05:00`).toLocaleTimeString("en-PK", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function TopPlayerCell({ label, row, value }: { label: string; row: TournamentPlayerRow | undefined; value: string }) {
  return (
    <View className="flex-1 items-center rounded-2xl py-4" style={{ backgroundColor: colors.background }}>
      <Text className="font-extrabold" style={{ color: colors.ink, fontSize: 26 }}>{value}</Text>
      <Text className="mt-0.5" style={{ color: colors.muted, fontSize: 11 }}>{label}</Text>
      {row && (
        <>
          <Text className="font-bold mt-1" style={{ color: colors.ink, fontSize: 12 }} numberOfLines={1}>{row.name}</Text>
          <Text style={{ color: colors.muted, fontSize: 10 }} numberOfLines={1}>{row.teamName.toUpperCase()}</Text>
        </>
      )}
    </View>
  );
}

function BoundaryCell({ label, value }: { label: string; value: number }) {
  return (
    <View className="flex-1 items-center rounded-2xl py-4" style={{ backgroundColor: colors.background }}>
      <Text className="font-extrabold" style={{ color: colors.ink, fontSize: 26 }}>{value}</Text>
      <Text className="mt-0.5" style={{ color: colors.muted, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

// ── JOIN ─────────────────────────────────────────────────────────────────────

// The exact same team cards (join/leave, host's Create Team/Add Myself,
// invite a player, add manually, team chat) the Game Details page's own
// Teams section already shows — reused wholesale rather than rebuilt, so
// joining/managing teams from inside the Hub stays the single real
// implementation, not a second copy to keep in sync. Only the top "Matches
// List" card (how you get into this very Hub) is skipped — see
// hideMatchesLink on TournamentTeamsSection.
function TournamentJoinTab({ gameId }: { gameId: string }) {
  const core = useHubCore(gameId);
  if (core.isLoading) return <HubLoading />;
  const { game } = core;
  if (!game) return null;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ paddingVertical: 12, paddingBottom: 40 }}>
      <TournamentTeamsSection game={game} hideMatchesLink />
    </ScrollView>
  );
}

// ── TEAMS ────────────────────────────────────────────────────────────────────

function TournamentTeamsTab({ gameId }: { gameId: string }) {
  const navigation = useNavigation<Nav>();
  const { data: teamsData, isLoading } = useTournamentTeams(gameId);
  const [query, setQuery] = useState("");
  const paymentStatuses = usePaymentStatusMap("game", gameId);

  if (isLoading) return <HubLoading />;
  const teams = (teamsData ?? []).filter((t) => t.status !== "REJECTED");
  const filtered = query.trim()
    ? teams.filter((t) => displayTeamName(t).toLowerCase().includes(query.trim().toLowerCase()))
    : teams;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <View className="flex-row items-center rounded-2xl px-3" style={{ backgroundColor: colors.background, height: 44, gap: 8 }}>
        <Ionicons name="search" size={16} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search teams"
          placeholderTextColor={colors.muted}
          style={{ flex: 1, color: colors.ink, fontSize: 14 }}
        />
      </View>
      {filtered.length === 0 ? (
        <EmptyNote text="No teams found." />
      ) : (
        <View className="flex-row flex-wrap mt-5" style={{ gap: 18 }}>
          {filtered.map((t) => (
            <Pressable
              key={t.id}
              onPress={() =>
                t.squad
                  ? navigation.navigate("SquadDetail", { squadId: t.squad.id })
                  : navigation.navigate("TournamentTeamDetail", { gameId, teamId: t.id })
              }
              className="items-center"
              style={{ width: "28%" }}
            >
              <View>
                <TeamVisual team={{ id: t.id, name: t.name, squad: t.squad }} size={72} />
                <PaymentStar status={(() => { const c = teamCaptainUserId(t); return c ? paymentStatuses.get(c) : undefined; })()} size={14} />
              </View>
              <Text className="text-center font-bold mt-2" style={{ color: colors.ink, fontSize: 12 }} numberOfLines={2}>
                {displayTeamName(t).toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

// ── MATCHES ──────────────────────────────────────────────────────────────────

function TournamentMatchesTab({ gameId }: { gameId: string }) {
  const core = useHubCore(gameId);
  const handleMatchPress = useMatchPress(gameId, core.isCricketSport);
  const scoreMatch = useScoreMatchAction(gameId);
  if (core.isLoading) return <HubLoading />;

  const poolsById = new Map(core.pools.map((p) => [p.id, { name: p.name }]));
  const matches = [...core.matches].sort((a, b) => a.round - b.round || a.sort_order - b.sort_order);

  if (matches.length === 0) return <EmptyNote text="No matches have been scheduled yet." />;
  const summary = [
    core.game?.players_per_team ? `${core.game.players_per_team} Players` : null,
    core.game?.sports?.name ?? null,
  ]
    .filter(Boolean)
    .join(" - ");

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
      {matches.map((m) => (
        <MatchVsCard
          key={m.id}
          match={m}
          groupLabel={groupLabelForMatch(m, poolsById)}
          summary={summary}
          nrrByTeam={core.nrrByTeam}
          liveCricketMatchIds={core.liveCricketMatchIds}
          onPress={() => handleMatchPress(m)}
          onScore={isMyMatchToScore(m, core.userId) ? () => scoreMatch(m) : undefined}
        />
      ))}
    </ScrollView>
  );
}

// ── POINTS ───────────────────────────────────────────────────────────────────

function TournamentPointsTab({ gameId }: { gameId: string }) {
  const core = useHubCore(gameId);
  const { data: nrrEntriesByMatch } = useTournamentMatchNRREntries(gameId, core.matches);
  if (core.isLoading) return <HubLoading />;
  const { game } = core;
  if (!game) return null;

  const teams = (core.teamsData ?? [])
    .filter((t) => t.status !== "REJECTED")
    .map((t) => ({ id: t.id, name: displayTeamName(t), pool_id: t.pool_id }));
  const showNRR = core.isCricketSport;
  // One section per group, then one per stage beyond the group stage
  // (semifinal, final, ...) as those get generated/added — see
  // computePointsSections. A format with no groups at all (League, or a
  // Manual tournament that never set up groups) still comes back as a
  // single "all teams" section, same as before this existed.
  const sections = computePointsSections(game.tournament_format ?? "KNOCKOUT", core.pools, teams, core.matches);

  if (sections.length === 0) {
    return (
      <EmptyNote
        text={
          game.tournament_format === "POOL"
            ? "No groups have been created yet."
            : "The points table will show up once matches are generated."
        }
      />
    );
  }

  const shareStandings = (label: string, teamIds: string[]) => {
    const rows = teamIds.map((id) => teams.find((t) => t.id === id)?.name ?? "").filter(Boolean);
    shareWithLink(buildGameShareUrl(gameId), `${label}\n${rows.join("\n")}`);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ paddingVertical: 8, paddingBottom: 40 }}>
      {sections.map((s) => (
        <StandingsPanel
          key={s.key}
          label={s.label}
          teams={s.teams}
          matches={s.matches}
          // Each table's NRR counts only that table's own matches.
          nrrByTeam={aggregateNRRForMatches(nrrEntriesByMatch, s.matches.map((m) => m.id))}
          showNRR={showNRR}
          onShare={() => shareStandings(s.label, s.teams.map((t) => t.id))}
        />
      ))}
    </ScrollView>
  );
}

// ── STATISTICS ───────────────────────────────────────────────────────────────

type StatRow = { id: string; name: string; team: string; value: string };
type StatCategory = { key: string; label: string; rows: StatRow[] };

function rankPlayers(players: TournamentPlayerRow[], value: (p: TournamentPlayerRow) => number, dir: "asc" | "desc", filter: (p: TournamentPlayerRow) => boolean) {
  return players.filter(filter).sort((a, b) => (dir === "desc" ? value(b) - value(a) : value(a) - value(b)));
}

function toRows(sorted: TournamentPlayerRow[], valueFn: (p: TournamentPlayerRow) => string): StatRow[] {
  return sorted.map((p, i) => ({ id: `${p.name}-${i}`, name: p.name, team: p.teamName, value: valueFn(p) }));
}

function buildStatCategories(players: TournamentPlayerRow[], partnerships: { matchId: string; teamName: string; batterA: string; runsA: number; batterB: string; runsB: number; totalRuns: number; totalBalls: number }[]): StatCategory[] {
  return [
    { key: "runs", label: "Runs", rows: toRows(rankPlayers(players, (p) => p.batting.runs, "desc", (p) => p.batting.runs > 0), (p) => `${p.batting.runs}`) },
    { key: "wickets", label: "Wickets", rows: toRows(rankPlayers(players, (p) => p.bowling.wickets, "desc", (p) => p.bowling.wickets > 0), (p) => `${p.bowling.wickets}`) },
    { key: "highestScore", label: "Highest Score", rows: toRows(rankPlayers(players, (p) => p.batting.highScore, "desc", (p) => p.batting.innings > 0), (p) => `${p.batting.highScore}${p.batting.highScoreNotOut ? "*" : ""}`) },
    {
      key: "bestBowling",
      label: "Best Bowling",
      rows: toRows(
        [...players].filter((p) => p.bowling.innings > 0).sort((a, b) => b.bowling.bestWickets - a.bowling.bestWickets || a.bowling.bestRuns - b.bowling.bestRuns),
        (p) => `${p.bowling.bestWickets}-${p.bowling.bestRuns}`
      ),
    },
    { key: "sixes", label: "Most Sixes", rows: toRows(rankPlayers(players, (p) => p.batting.sixes, "desc", (p) => p.batting.sixes > 0), (p) => `${p.batting.sixes}`) },
    { key: "fours", label: "Most Fours", rows: toRows(rankPlayers(players, (p) => p.batting.fours, "desc", (p) => p.batting.fours > 0), (p) => `${p.batting.fours}`) },
    { key: "stumpings", label: "Stumpings", rows: toRows(rankPlayers(players, (p) => p.fielding.stumpings, "desc", (p) => p.fielding.stumpings > 0), (p) => `${p.fielding.stumpings}`) },
    { key: "catches", label: "Catches", rows: toRows(rankPlayers(players, (p) => p.fielding.catches, "desc", (p) => p.fielding.catches > 0), (p) => `${p.fielding.catches}`) },
    { key: "runouts", label: "Runouts", rows: toRows(rankPlayers(players, (p) => p.fielding.runouts, "desc", (p) => p.fielding.runouts > 0), (p) => `${p.fielding.runouts}`) },
    { key: "fastest50", label: "Fastest 50", rows: toRows(rankPlayers(players, (p) => p.fastestFifty ?? Infinity, "asc", (p) => p.fastestFifty !== null), (p) => `${p.fastestFifty} balls`) },
    { key: "fastest100", label: "Fastest 100", rows: toRows(rankPlayers(players, (p) => p.fastestHundred ?? Infinity, "asc", (p) => p.fastestHundred !== null), (p) => `${p.fastestHundred} balls`) },
    {
      key: "partnership",
      label: "Best Partnership",
      rows: partnerships.map((p, i) => ({ id: `${p.matchId}-${i}`, name: `${p.batterA} & ${p.batterB}`, team: p.teamName, value: `${p.totalRuns} (${p.totalBalls}b)` })),
    },
    { key: "ballsFaced", label: "Most Balls Faced", rows: toRows(rankPlayers(players, (p) => p.batting.balls, "desc", (p) => p.batting.balls > 0), (p) => `${p.batting.balls}`) },
    { key: "innings6s", label: "Innings 6's", rows: toRows(rankPlayers(players, (p) => p.mostSixesInnings, "desc", (p) => p.mostSixesInnings > 0), (p) => `${p.mostSixesInnings}`) },
    { key: "innings4s", label: "Innings 4's", rows: toRows(rankPlayers(players, (p) => p.mostFoursInnings, "desc", (p) => p.mostFoursInnings > 0), (p) => `${p.mostFoursInnings}`) },
    { key: "battingAvg", label: "Bat Average", rows: toRows(rankPlayers(players, (p) => p.batting.average, "desc", (p) => p.batting.innings > 0), (p) => p.batting.average.toFixed(2)) },
    { key: "battingSR", label: "Bat Strike Rate", rows: toRows(rankPlayers(players, (p) => p.batting.strikeRate, "desc", (p) => p.batting.balls > 0), (p) => p.batting.strikeRate.toFixed(1)) },
    { key: "economy", label: "Best Economy", rows: toRows(rankPlayers(players, (p) => p.bestInningsEconomy ?? Infinity, "asc", (p) => p.bestInningsEconomy !== null), (p) => (p.bestInningsEconomy as number).toFixed(2)) },
    { key: "maidens", label: "Most Maidens", rows: toRows(rankPlayers(players, (p) => p.bowling.maidens, "desc", (p) => p.bowling.maidens > 0), (p) => `${p.bowling.maidens}`) },
    { key: "dots", label: "Bowl Dots", rows: toRows(rankPlayers(players, (p) => p.bowling.dots, "desc", (p) => p.bowling.dots > 0), (p) => `${p.bowling.dots}`) },
  ];
}

function StatAvatar({ seed, size = 40 }: { seed: string; size?: number }) {
  return <GeneratedEntityVisual id={seed} name={seed} kind="player" size={size} style={{ borderRadius: size / 2 }} />;
}

function StatisticsDetailModal({ visible, onClose, categories, gameId }: { visible: boolean; onClose: () => void; categories: StatCategory[]; gameId: string }) {
  const [activeKey, setActiveKey] = useState(categories[0]?.key ?? "");
  const active = categories.find((c) => c.key === activeKey) ?? categories[0];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.surface }}>
        <LinearGradient colors={colors.heroGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ paddingTop: 48, paddingBottom: 10, paddingHorizontal: 16 }}>
          <View className="flex-row items-center justify-between">
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={24} color="white" />
            </Pressable>
            <Text className="text-jazba-white font-bold text-base">Statistics</Text>
            <Pressable
              onPress={() => {
                if (!active) return;
                const text = active.rows.map((r, i) => `${i + 1}. ${r.name} (${r.team}) — ${r.value}`).join("\n");
                shareWithLink(buildGameShareUrl(gameId), `${active.label}\n${text}`);
              }}
              hitSlop={10}
            >
              <Ionicons name="share-social-outline" size={20} color="white" />
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 20, paddingTop: 14 }}>
            {categories.map((c) => {
              const isActive = c.key === activeKey;
              return (
                <Pressable key={c.key} onPress={() => setActiveKey(c.key)}>
                  <Text style={{ color: "white", fontWeight: isActive ? "800" : "500", fontSize: 13, opacity: isActive ? 1 : 0.65 }}>{c.label}</Text>
                  {isActive && <View style={{ height: 2, backgroundColor: "white", marginTop: 6, borderRadius: 1 }} />}
                </Pressable>
              );
            })}
          </ScrollView>
        </LinearGradient>

        {!active || active.rows.length === 0 ? (
          <EmptyNote text="No data to show." />
        ) : (
          <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
            {active.rows.map((r, i) => (
              <View key={r.id} className="flex-row items-center px-4 py-3" style={{ borderBottomWidth: 1, borderBottomColor: colors.border, gap: 12 }}>
                <View className="items-center justify-center rounded-full" style={{ width: 24, height: 24, backgroundColor: colors.primaryLight }}>
                  <Text className="font-bold" style={{ color: colors.primaryDark, fontSize: 11 }}>{i + 1}</Text>
                </View>
                <StatAvatar seed={r.name} />
                <View className="flex-1">
                  <Text className="font-bold" style={{ color: colors.ink, fontSize: 14 }} numberOfLines={1}>{r.name}</Text>
                  <Text style={{ color: colors.muted, fontSize: 11 }} numberOfLines={1}>{r.team.toUpperCase()}</Text>
                </View>
                <Text className="font-extrabold" style={{ color: colors.ink, fontSize: 16 }}>{r.value}</Text>
              </View>
            ))}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

function TournamentStatisticsTab({ gameId }: { gameId: string }) {
  const core = useHubCore(gameId);
  const { data: stats, isLoading: statsLoading } = useTournamentCricketStats(gameId, core.matches);
  const [showMore, setShowMore] = useState(false);

  if (core.isLoading) return <HubLoading />;
  if (!core.isCricketSport) return <EmptyNote text="Statistics aren't available for this sport yet." />;
  if (statsLoading) return <HubLoading />;

  const players = stats?.players ?? [];
  const partnerships = stats?.partnerships ?? [];
  if (players.length === 0) return <EmptyNote text="Statistics will appear here once matches are completed." />;

  const categories = buildStatCategories(players, partnerships);
  const overviewKeys = ["runs", "wickets", "highestScore", "bestBowling", "sixes", "fours", "stumpings", "catches"];
  const overview = categories.filter((c) => overviewKeys.includes(c.key) && c.rows.length > 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        <View className="flex-row flex-wrap" style={{ gap: 12 }}>
          {overview.map((c) => {
            const leader = c.rows[0];
            return (
              <View key={c.key} className="rounded-2xl items-center py-4" style={{ width: "47%", backgroundColor: colors.surfaceRaised, ...cardShadow }}>
                <StatAvatar seed={leader.name} size={48} />
                <Text className="font-extrabold mt-2" style={{ color: colors.ink, fontSize: 22 }}>{leader.value}</Text>
                <Text style={{ color: colors.muted, fontSize: 11 }}>{c.label}</Text>
                <Text className="font-bold mt-1" style={{ color: colors.ink, fontSize: 12 }} numberOfLines={1}>{leader.name}</Text>
                <Text style={{ color: colors.muted, fontSize: 10 }} numberOfLines={1}>{leader.team.toUpperCase()}</Text>
              </View>
            );
          })}
        </View>
        <Pressable
          onPress={() => setShowMore(true)}
          className="self-center rounded-full mt-5 px-5 py-2.5"
          style={{ borderWidth: 1, borderColor: colors.border }}
        >
          <Text className="font-semibold" style={{ color: colors.ink, fontSize: 13 }}>More Statistics</Text>
        </Pressable>
      </ScrollView>
      <StatisticsDetailModal visible={showMore} onClose={() => setShowMore(false)} categories={categories} gameId={gameId} />
    </View>
  );
}

// ── MANAGE (regular game only) ───────────────────────────────────────────────

// Collapsible card chrome every Manage-tab section shares — icon-in-a-circle,
// bold title, muted description, and a chevron that toggles the content
// below. Same shape ManualGroupsPanel's own "Choose Qualified Teams" card
// already used (and the Game/Tournament Details card on GameDetailScreen),
// now reused for every Setup/Groups/Qualified Teams/Matches card per the
// Manage-tab screenshot. Duplicated into TournamentMatchesScreen.tsx too,
// same as this file's other small presentational pieces.
function ManageSection({
  icon,
  title,
  description,
  defaultExpanded = true,
  children,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  title: string;
  description?: string;
  defaultExpanded?: boolean;
  children: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  return (
    <View className="rounded-2xl bg-surface px-4" style={cardShadow}>
      <Pressable onPress={() => setExpanded((v) => !v)} className="flex-row items-center py-4" style={{ gap: 12 }}>
        <View className="items-center justify-center rounded-full" style={{ width: 40, height: 40, backgroundColor: colors.primaryLight }}>
          <Ionicons name={icon} size={19} color={colors.primaryDark} />
        </View>
        <View className="flex-1">
          <Text className="text-ink font-bold text-base">{title}</Text>
          {description && <Text className="text-muted text-xs mt-0.5">{description}</Text>}
        </View>
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={20} color={colors.muted} />
      </Pressable>
      {expanded && (
        <View className="pb-4" style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 14 }}>
          {children}
        </View>
      )}
    </View>
  );
}

// A regular team-based game's own host controls — Cancel/Book Venue, plus
// the legacy flat-player-list invite controls (host-only, no-op for a
// team-based game created after that flow's default changed, since every
// team's own invite/add-manually controls already live inline on its card
// in the Home/Join tabs' TournamentTeamsSection instead). Host-only; this
// tab is never shown to anyone else (see visibleTabs in the screen below).
function GameManageTab({ gameId }: { gameId: string }) {
  const navigation = useNavigation<Nav>();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: game, isLoading } = useGameDetail(gameId);
  const { data: teamsData } = useTournamentTeams(gameId);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showAddManualPlayer, setShowAddManualPlayer] = useState(false);
  const [addingManualPlayer, setAddingManualPlayer] = useState(false);
  const [showInviteSquadModal, setShowInviteSquadModal] = useState(false);
  const approvePlayer = useApprovePlayer(gameId);
  const addManualPlayer = useAddManualGamePlayer(gameId);
  const rejectPlayer = useRejectPlayer(gameId);
  const sendSquadInvite = useSendGameSquadInvite(gameId);
  const { data: squadInvites } = useGameSquadInvitesForGame(gameId);
  const createInvite = useCreateGameInvite(gameId);
  const cancelGame = useCancelGame();
  const { data: gameMatches } = useTournamentMatches(gameId);

  if (isLoading || !game) return <HubLoading />;

  const isTeamBased = game.number_of_teams != null;
  const hostIds = [...new Set([game.creator_id, ...(game.co_host_ids ?? [])])];
  const pendingRequests = game.game_players.filter((p) => p.status === "PENDING");
  const joinedPlayers = game.game_players.filter((p) => p.status === "JOINED");
  const emptySlots = Math.max(0, game.max_players - joinedPlayers.length);
  const isFull = game.status === "FULL" || joinedPlayers.length >= game.max_players;
  const hasEnded = new Date(`${game.end_date ?? game.game_date}T${game.end_time}+05:00`).getTime() < Date.now();
  const isCancelled = game.status === "CANCELLED";
  const isCompleted = isGameCompleted(game);
  const isApprovingOrRejecting = approvePlayer.isPending || rejectPlayer.isPending;

  // Same Book Venue / Cancel logic GameDetailScreen's own details page used
  // before the tabbed redesign — now lives in this Setup card instead of
  // the Home tab, per the Manage-tab-redesign screenshot.
  const isOpen = (game.status === "OPEN" || game.status === "FULL") && !hasEnded;
  const hasLinkedVenue = !!game.venue_id;
  const hasCustomVenue = !!game.custom_venue_name;
  const isVenueBooked = hasLinkedVenue ? !!game.booking_id || game.venue_contacted : hasCustomVenue;
  const showBookVenue = isTeamBased && (hasLinkedVenue || hasCustomVenue);
  // Delete stays available until scoring starts on any match — not tied to
  // whether the venue was booked.
  const canDelete = gameMatches !== undefined && canHostDeleteGame(game.status, gameMatches);
  const showSetup = (isOpen && showBookVenue) || canDelete;

  const handleCancel = () => {
    Alert.alert("Delete Game", "This will delete the game for all players. This cannot be undone.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Delete Game",
        style: "destructive",
        onPress: () => cancelGame.mutate(game.id, { onSuccess: () => navigation.goBack(), onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not cancel.")) }),
      },
    ]);
  };

  const handleApprove = (gamePlayerId: string, name: string | null) => {
    approvePlayer.mutate(gamePlayerId, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, `Could not approve ${name ?? "player"}.`)) });
  };

  const handleReject = (gamePlayerId: string, name: string | null) => {
    Alert.alert("Reject Request", `Reject ${name ?? "this player"}'s request to join?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Reject", style: "destructive", onPress: () => rejectPlayer.mutate(gamePlayerId, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not reject request.")) }) },
    ]);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 16 }}>
      {showSetup && (
        <ManageSection icon="settings-outline" title="Game Setup" description="Manage venue and game status.">
          {cancelGame.isPending ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <View className="flex-row" style={{ gap: 12 }}>
              {isOpen && showBookVenue && (
                <Pressable
                  onPress={() => {
                    if (isVenueBooked) return;
                    navigation.navigate("VenueDetail", { venueId: game.venue_id!, forGameId: game.id });
                  }}
                  disabled={isVenueBooked}
                  className="flex-1 flex-row items-center justify-center rounded-full py-3"
                  style={{ gap: 6, borderWidth: 1.5, borderColor: isVenueBooked ? colors.border : colors.primary }}
                >
                  <Ionicons name="location-outline" size={16} color={isVenueBooked ? colors.muted : colors.primary} />
                  <Text className="font-bold text-sm" style={{ color: isVenueBooked ? colors.muted : colors.primary }}>
                    {isVenueBooked ? "Venue Booked" : "Book Venue"}
                  </Text>
                </Pressable>
              )}
              {canDelete && (
                <Pressable
                  onPress={handleCancel}
                  className="flex-1 flex-row items-center justify-center rounded-full py-3"
                  style={{ gap: 6, borderWidth: 1.5, borderColor: colors.danger }}
                >
                  <Ionicons name="trash-outline" size={16} color={colors.danger} />
                  <Text className="font-bold text-sm" style={{ color: colors.danger }}>Delete Game</Text>
                </Pressable>
              )}
            </View>
          )}
        </ManageSection>
      )}

      {!isTeamBased && (
        <ManageSection icon="person-add-outline" title="Invite & Manage Players" description="Invite players or approve join requests.">
          <View style={{ gap: 10 }}>
            {!isCancelled && !isCompleted && (
              <>
                <Pressable onPress={() => setShowInviteModal(true)} className="flex-row items-center border border-border rounded-xl px-4 py-3" style={{ gap: 10 }}>
                  <Ionicons name="person-add-outline" size={18} color={colors.primaryDark} />
                  <Text className="text-ink font-semibold text-sm">Invite Players</Text>
                </Pressable>
                <Pressable onPress={() => setShowInviteSquadModal(true)} className="flex-row items-center border border-border rounded-xl px-4 py-3" style={{ gap: 10 }}>
                  <Ionicons name="people-outline" size={18} color={colors.primaryDark} />
                  <Text className="text-ink font-semibold text-sm">Invite a Team</Text>
                </Pressable>
              </>
            )}
            {emptySlots > 0 && !isCancelled && !hasEnded && !isCompleted && (
              <Pressable onPress={() => setShowAddManualPlayer(true)} className="flex-row items-center border border-border rounded-xl px-4 py-3" style={{ gap: 10 }}>
                <Ionicons name="person-outline" size={18} color={colors.primaryDark} />
                <Text className="text-ink font-semibold text-sm">Add Player Manually</Text>
              </Pressable>
            )}
          </View>

          {pendingRequests.length > 0 && (
            <View className="mt-5">
              <Text className="text-ink font-semibold text-sm mb-1">Join Requests ({pendingRequests.length})</Text>
              <Text className="text-muted text-xs mb-2">Approve players before they're added to the game.</Text>
              {pendingRequests.map((p) => (
                <View key={p.id} className="py-3 border-b border-border">
                  <View className="flex-row items-center" style={{ gap: 12 }}>
                    <View className="flex-1">
                      <Text className="text-ink font-medium text-sm" numberOfLines={1}>{p.profiles?.full_name ?? "Player"}</Text>
                    </View>
                    <Pressable onPress={() => handleReject(p.id, p.profiles?.full_name ?? null)} disabled={isApprovingOrRejecting} className="border border-border rounded-[10px] px-3 py-1.5">
                      <Text className="text-muted" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase" }}>Reject</Text>
                    </Pressable>
                    <Pressable onPress={() => handleApprove(p.id, p.profiles?.full_name ?? null)} disabled={isApprovingOrRejecting || isFull || isCancelled || hasEnded}>
                      <GradientFill className="rounded-[10px] px-3 py-1.5">
                        <Text className="text-jazba-white" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase" }}>Approve</Text>
                      </GradientFill>
                    </Pressable>
                  </View>
                </View>
              ))}
              {isFull && <Text className="text-orange-600 text-xs mt-2">Game is full — reject remaining requests or remove a player to approve more.</Text>}
            </View>
          )}
        </ManageSection>
      )}

      {/* The game's one match — same match card as a tournament's Manage tab:
          Select Scorer, Go To Scorecard, Enter Score Manually, set time. */}
      {isTeamBased && !isCancelled && (
        <HeadToHeadMatchCard
          game={game}
          isHost={!!userId && hostIds.includes(userId)}
          teams={(teamsData ?? []).filter((t) => t.status !== "REJECTED")}
          inManageTab
        />
      )}

      {isTeamBased && (
        <Text className="text-muted text-xs text-center px-4">Invite players or fill slots from each team's card on the Home or Join tab.</Text>
      )}

      <InviteUsersModal
        visible={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        title={`Invite Players · ${game.title}`}
        excludeIds={[...hostIds, ...game.game_players.map((p) => p.user_id).filter((id): id is string => !!id)]}
        onInvite={async (user) => {
          if (!userId) return;
          await createInvite.mutateAsync({ invitedUserId: user.id, invitedBy: userId });
        }}
      />

      <AddManualMemberModal
        visible={showAddManualPlayer}
        onClose={() => setShowAddManualPlayer(false)}
        submitting={addingManualPlayer}
        maxPlayers={emptySlots}
        onSubmit={async (players) => {
          setAddingManualPlayer(true);
          let addedCount = 0;
          try {
            for (const { name, email } of players) {
              await addManualPlayer.mutateAsync({ name, email });
              addedCount++;
            }
            setShowAddManualPlayer(false);
          } catch (err) {
            if (addedCount > 0) {
              Alert.alert("Some Players Weren't Added", `Added ${addedCount} of ${players.length} player(s). ${getFriendlyErrorMessage(err, "Could not add the rest.")}`);
              setShowAddManualPlayer(false);
            } else {
              Alert.alert("Error", getFriendlyErrorMessage(err, "Could not add the player(s)."));
            }
          } finally {
            setAddingManualPlayer(false);
          }
        }}
      />

      <InviteSquadModal
        visible={showInviteSquadModal}
        onClose={() => setShowInviteSquadModal(false)}
        submitting={sendSquadInvite.isPending}
        alreadyInvitedSquadIds={(squadInvites ?? []).map((i) => i.squad_id)}
        onInvite={(squadId, squadName) => {
          if (!userId) return;
          sendSquadInvite.mutate(
            { squadId, invitedBy: userId },
            { onSuccess: () => Alert.alert("Invited", `Invite sent to "${squadName}".`), onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send invite.")) }
          );
        }}
      />
    </ScrollView>
  );
}

// ── screen ───────────────────────────────────────────────────────────────────

export default function TournamentHubScreen() {
  const { params } = useRoute<Route>();
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const defaultHeaderHeight = useDetailHeaderHeight();
  const tournamentHeaderHeight = useDetailHeaderHeight(TOURNAMENT_DETAIL_IMAGE_RATIO);
  const gameId = params.gameId;
  // Home's "Join" on a Games near you card opens straight on the JOIN tab
  // (falls back to HOME below if that tab isn't shown for this game).
  const [activeTab, setActiveTab] = useState<HubTab>(params.initialTab ?? "HOME");

  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: game } = useGameDetail(gameId);
  const { data: teamsData } = useTournamentTeams(gameId);
  // The server marks the game COMPLETED the moment its last match is scored
  // (or the final is decided) — reload it then so this page and the lists
  // show "Completed" straight away instead of on the next refresh.
  const queryClient = useQueryClient();
  const { data: hubMatches } = useTournamentMatches(gameId);
  const hubAllScoredKey = (hubMatches ?? []).length > 0 && (hubMatches ?? []).every((m) => m.status === "COMPLETED")
    ? (hubMatches ?? []).map((m) => m.id).join(",")
    : "";
  useEffect(() => {
    if (!hubAllScoredKey || !game || game.status === "COMPLETED" || game.status === "CANCELLED") return;
    const t = setTimeout(() => {
      queryClient.invalidateQueries({ queryKey: ["game", gameId] });
      queryClient.invalidateQueries({ queryKey: ["games"] });
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hubAllScoredKey, game?.status, gameId]);
  const { data: chatUnreadCount } = useGameChatUnreadCount(gameId, userId);
  // Same gating GameDetailScreen's own chat icon uses — the host/co-host,
  // or a player actually seated (JOINED) on an approved team, not just
  // anyone who happens to open this tournament.
  const isHost = !!game && (game.creator_id === userId || (!!userId && (game.co_host_ids ?? []).includes(userId)));
  const isApprovedParticipant =
    !!userId &&
    (teamsData ?? []).some(
      (t) => t.status === "APPROVED" && t.tournament_team_members.some((m) => m.user_id === userId && m.status === "JOINED")
    );
  const canOpenChat = isHost || isApprovedParticipant;
  const isTournament = game?.game_type === "TOURNAMENT";
  // A regular team-based game has no non-host content for the MANAGE slot
  // (no scoring-assignment setup to watch, unlike a tournament's Scoring
  // tab) — its tab list just omits MANAGE entirely for everyone but the
  // host, rather than relabeling it.
  const isCompletedTournament = isTournament && game?.status === "COMPLETED";
  // A completed tournament has nothing left to manage/score and no more
  // teams to join — drop both tabs for host and non-host alike once it's
  // done, same as a regular completed game's own "nothing left to do" state.
  //
  // A regular game is a single Team A vs Team B match, so the tournament-only
  // tabs (TEAMS list, POINTS table, STATISTICS) aren't shown there.
  const GAME_ONLY_HIDDEN: readonly HubTab[] = ["TEAMS", "POINTS", "STATISTICS"];
  const visibleTabs: readonly HubTab[] = isCompletedTournament
    ? HUB_TABS.filter((t) => t !== "MANAGE" && t !== "JOIN")
    : !isTournament
      ? HUB_TABS.filter((t) => !GAME_ONLY_HIDDEN.includes(t) && (isHost || t !== "MANAGE"))
      : HUB_TABS;

  // If the tournament completes while this screen is already open on a tab
  // that just dropped out of visibleTabs (JOIN/MANAGE), fall back to HOME
  // instead of leaving that tab's content rendered with no way back to it.
  useEffect(() => {
    if (!visibleTabs.includes(activeTab)) setActiveTab("HOME");
  }, [visibleTabs, activeTab]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Compact header (max ~20% of the screen): back, the game's tile,
          name and one info line, chat — then the tabs. */}
      <BrandHeader style={{ paddingTop: insets.top + 6, paddingHorizontal: 16, minHeight: game?.game_type === "TOURNAMENT" ? tournamentHeaderHeight : defaultHeaderHeight, justifyContent: "space-between" }} coverImageUrl={game?.cover_url}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 44 }}>
          <BrandIconButton onPress={() => navigation.goBack()} />
          {game ? <BrandGameTile id={game.id} sport={game.sports?.name} imageUrl={game.icon_url} size={40} /> : null}
          <View className="flex-1">
            <Text numberOfLines={1} style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 21, lineHeight: 23, color: "#FFFFFF", textTransform: "uppercase", paddingTop: 2 }}>
              {game?.title ?? (isTournament ? "Tournament" : "Game")}
            </Text>
            <View className="flex-row items-center" style={{ gap: 6, marginTop: 1 }}>
              {game?.status === "CANCELLED" ? (
                <View style={{ height: 16, paddingHorizontal: 5, borderRadius: 5, backgroundColor: "#E11D48", justifyContent: "center" }}>
                  <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 11, letterSpacing: 0.8, textTransform: "uppercase", color: "#FFFFFF" }}>Cancelled</Text>
                </View>
              ) : null}
              <Text numberOfLines={1} className="flex-1" style={{ fontSize: 11.5, color: "rgba(255,255,255,0.72)" }}>
                {[
                  isTournament ? "Tournament" : "Game",
                  game?.sports?.name,
                  game?.tournament_format ? (game.tournament_format === "POOL" ? "Groups + Knockout" : game.tournament_format) : null,
                  game?.number_of_teams ? `${game.number_of_teams} Teams` : null,
                  game?.venues?.name ?? game?.custom_venue_name,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </View>
          </View>
          {canOpenChat && (
            <Pressable
              onPress={() =>
                navigation.navigate("GameChat", {
                  gameId,
                  gameTitle: game?.title,
                  isTournament,
                  sportName: game?.sports?.name,
                })
              }
              hitSlop={8}
              accessibilityLabel="Open chat"
              className="items-center justify-center"
              style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.1)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" }}
            >
              <ChatIcon size={20} unreadCount={chatUnreadCount} />
            </Pressable>
          )}
        </View>
        <HubTabBar tabs={visibleTabs} active={activeTab} onChange={setActiveTab} isHost={isHost} isTournament={isTournament} />
      </BrandHeader>
      <View style={{ flex: 1 }}>
        {activeTab === "HOME" && <TournamentHomeTab gameId={gameId} />}
        {activeTab === "JOIN" && <TournamentJoinTab gameId={gameId} />}
        {activeTab === "TEAMS" && <TournamentTeamsTab gameId={gameId} />}
        {activeTab === "MATCHES" && <TournamentMatchesTab gameId={gameId} />}
        {activeTab === "POINTS" && <TournamentPointsTab gameId={gameId} />}
        {activeTab === "STATISTICS" && <TournamentStatisticsTab gameId={gameId} />}
        {activeTab === "MANAGE" &&
          (isTournament
            ? isHost
              ? <TournamentDashboardTab gameId={gameId} embedded />
              : <TournamentScoringTab gameId={gameId} />
            : isHost
              ? <GameManageTab gameId={gameId} />
              : null)}
      </View>
    </View>
  );
}
