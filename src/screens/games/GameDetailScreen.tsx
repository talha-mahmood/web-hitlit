import PullToRefresh from "../../components/PullToRefresh";
import { useDetailHeaderHeight } from "../../lib/detailHeader";
import PaymentSection from "../../components/PaymentSection";
import { useEffect, useState } from "react";
import { View, Text, ScrollView, Pressable, Alert, ActivityIndicator, Modal, TextInput } from "react-native";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Clipboard from "expo-clipboard";
import { useGameDetail, useJoinGame, useLeaveGame, useCancelGame, useApprovePlayer, useRejectPlayer, useRemovePlayer, useAddManualGamePlayer, useUpdateGame } from "../../hooks/useGames";
import LocationChoiceModal, { type LocationChoiceResult } from "../../components/LocationChoiceModal";
import { useGameChatUnreadCount } from "../../hooks/useGameMessages";
import { useTournamentTeams } from "../../hooks/useTournamentTeams";
import { useTournamentMatches } from "../../hooks/useTournamentMatches";
import { canHostDeleteGame } from "../../lib/gameDeletion";
import {
  useMyPendingGameInvite,
  useCreateGameInvite,
  useAcceptGameInvite,
  useDeclineGameInvite,
  useMyPendingTeamInvite,
  useAcceptTeamInvite,
  useDeclineTeamInvite,
} from "../../hooks/useInvites";
import { useDismissedInvites } from "../../lib/useDismissedInvites";
import { useSquadFillGameSlots, useSendGameSquadInvite, useGameSquadInvitesForGame } from "../../hooks/useSquadTeamFill";
import { useAuthStore } from "../../store/authStore";
import { colors, primaryButtonShadow, cardShadow } from "../../constants/theme";
import type { GamesStackParamList } from "../../navigation/GamesStackNavigator";
import type { GameDetail } from "../../lib/api/games";
import InviteUsersModal from "../../components/InviteUsersModal";
import SquadFillModal from "../../components/SquadFillModal";
import AddManualMemberModal from "../../components/AddManualMemberModal";
import InviteSquadModal from "../../components/InviteSquadModal";
import ChatIcon from "../../components/ChatIcon";
import BlinkingEyeIcon from "../../components/BlinkingEyeIcon";
import TournamentTeamsSection from "./TournamentTeamsSection";
import type { Database } from "../../types/database.types";
import { getSportIcon } from "../../lib/sportIcons";
import { GAME_SKILL_COLORS, GENDER_COLORS, timeBadgeColor, dayLabel } from "../../lib/badgeColors";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { addMinutesWithOverflow } from "../../lib/gameFormHelpers";
import GradientFill, { SunsetBackdrop } from "../../components/GradientFill";
import { BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandCourtArt } from "../../components/BrandSportVisual";
import CoverImageBackdrop from "../../components/CoverImageBackdrop";
import { BrandPill } from "../../components/HomeWideCards";
import { BrandButton, BrandNote } from "../../components/BrandForm";
import { SkeletonDetailHeader } from "../../components/Skeleton";
import { PlayerRatingWrap } from "../../components/RatingBadge";

type DetailRoute = RouteProp<GamesStackParamList, "GameDetail">;
type Nav = NativeStackNavigationProp<GamesStackParamList, "GameDetail">;

// ── helpers ───────────────────────────────────────────────────────────────────

function formatDateFull(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-PK", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

// start_time/end_time are TIME columns ('HH:MM:SS'), combine with game_date for display
function formatTime(dateStr: string, timeStr: string): string {
  return new Date(`${dateStr}T${timeStr}+05:00`).toLocaleTimeString("en-PK", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

// A multi-day tournament's real span is game_date..end_date.
function formatDateRangeFull(gameDate: string, endDate: string): string {
  const [sy, sm, sd] = gameDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  const fmt = (y: number, m: number, d: number) =>
    new Date(y, m - 1, d).toLocaleDateString("en-PK", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  return `${fmt(sy, sm, sd)} – ${fmt(ey, em, ed)}`;
}

// ── sub-components ────────────────────────────────────────────────────────────

function InfoRow({
  icon,
  label,
  value,
  action,
  pillColor,
  badge,
  divider = true,
  onPress,
  valueColor,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  value: string;
  action?: React.ReactNode;
  // When set, the value renders as a solid colored pill instead of plain
  // text — used for info that also carries color meaning elsewhere in the
  // app (skill level, open-to, entry fee), same palette as the list cards.
  pillColor?: string;
  // A small colored tag shown next to the label (e.g. "Today") — distinct
  // from `pillColor`, which recolors the value itself.
  badge?: { label: string; color: string };
  // Thin separator under the row — every row has one except the last in a
  // given section (pass divider={false} there).
  divider?: boolean;
  // Makes the whole row tappable (e.g. a host filling in "Set Location").
  onPress?: () => void;
  // Overrides the plain-text value's color — used for a "Set X" placeholder.
  valueColor?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      className="flex-row items-center py-3"
      style={{ gap: 12, borderBottomWidth: divider ? 1 : 0, borderBottomColor: colors.border }}
    >
      <View
        className="items-center justify-center"
        style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primaryLight }}
      >
        <Ionicons name={icon} size={17} color={colors.primaryDark} />
      </View>
      <View className="flex-1">
        <View className="flex-row items-center" style={{ gap: 6 }}>
          <Text className="text-muted text-xs">{label}</Text>
          {badge && (
            <View
              style={{
                backgroundColor: badge.color,
                paddingHorizontal: 6,
                paddingVertical: 1,
                borderRadius: 999,
              }}
            >
              <Text style={{ color: "white", fontSize: 10, fontWeight: "700" }}>{badge.label}</Text>
            </View>
          )}
        </View>
        {pillColor ? (
          pillColor === colors.primary ? (
            <GradientFill
              style={{
                alignSelf: "flex-start",
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 999,
                marginTop: 4,
              }}
            >
              <Text style={{ color: "white", fontSize: 12, fontWeight: "700" }}>{value}</Text>
            </GradientFill>
          ) : (
            <View
              style={{
                backgroundColor: pillColor,
                alignSelf: "flex-start",
                paddingHorizontal: 8,
                paddingVertical: 3,
                borderRadius: 999,
                marginTop: 4,
              }}
            >
              <Text style={{ color: "white", fontSize: 12, fontWeight: "700" }}>{value}</Text>
            </View>
          )
        ) : (
          <Text className="text-ink font-bold mt-0.5" style={{ fontSize: 13.5, ...(valueColor ? { color: valueColor } : {}) }}>
            {value}
          </Text>
        )}
      </View>
      {action}
    </Pressable>
  );
}

const AVATAR_COLORS = ["#2F5BFF", "#C2370A", "#15803D", "#6D28D9", "#B45309", "#0369A1", "#BE185D"];

function PlayerAvatar({
  userId,
  name,
  avatar,
  isCreator,
  isManual,
  onRemove,
  onPressAvatar,
}: {
  // The player shown (for their rating badge).
  userId?: string | null;
  name: string | null;
  avatar: string | null;
  isCreator: boolean;
  // A host-entered player with no app account — shown with the app's
  // default avatar image instead of initials.
  isManual?: boolean;
  onRemove?: () => void;
  onPressAvatar?: () => void;
}) {
  const initials = (name ?? "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";
  const bg = AVATAR_COLORS[(name ?? "").length % AVATAR_COLORS.length];
  return (
    <View className="items-center" style={{ width: "20%" }}>
      <Pressable onPress={onPressAvatar} disabled={!onPressAvatar}>
        <PlayerRatingWrap userId={userId} size={42}>
        {isManual ? (
          <Image source={require("../../../assets/avatar.png")} style={{ width: 42, height: 42, borderRadius: 21 }} />
        ) : avatar ? (
          <Image source={{ uri: avatar }} style={{ width: 42, height: 42, borderRadius: 21 }} />
        ) : (
          <View className="items-center justify-center" style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: bg }}>
            <Text style={{ color: "#FFFFFF", fontSize: 13 }} className="font-extrabold">{initials}</Text>
          </View>
        )}
        </PlayerRatingWrap>
        {isCreator && (
          <View style={{ position: "absolute", bottom: -5, alignSelf: "center", backgroundColor: colors.ember, paddingHorizontal: 4, borderRadius: 4 }}>
            <Text style={{ color: "#0B0B14", fontSize: 7, letterSpacing: 0.4 }} className="font-extrabold">HOST</Text>
          </View>
        )}
        {onRemove && (
          <Pressable onPress={onRemove} hitSlop={8} className="absolute -top-1 -right-1 bg-danger rounded-full w-5 h-5 items-center justify-center border-2 border-white">
            <Ionicons name="close" size={11} color="white" />
          </Pressable>
        )}
      </Pressable>
      <Text className="mt-1.5 text-center font-semibold" style={{ fontSize: 10.5, color: colors.inkSecondary }} numberOfLines={1}>
        {(name ?? "Player").split(" ")[0]}
      </Text>
    </View>
  );
}

function EmptySlot() {
  return (
    <View className="items-center" style={{ width: "20%" }}>
      <View className="items-center justify-center" style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 2, borderColor: colors.border }}>
        <Ionicons name="add" size={16} color={colors.muted} />
      </View>
      <Text className="text-muted mt-1.5 font-semibold" style={{ fontSize: 10.5 }}>Open</Text>
    </View>
  );
}

function skillLevelLabel(skill: string | null): string {
  if (!skill) return "Not specified";
  return skill.charAt(0).toUpperCase() + skill.slice(1);
}

function PendingRequestRow({ userId, name, avatar, skill, location, onApprove, onReject, onPressAvatar, disabled, approveDisabled }: { userId?: string | null; name: string | null; avatar: string | null; skill: string | null; location: string | null; onApprove: () => void; onReject: () => void; onPressAvatar?: () => void; disabled: boolean; approveDisabled?: boolean }) {
  const initials = (name ?? "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";
  const bg = AVATAR_COLORS[(name ?? "").length % AVATAR_COLORS.length];
  return (
    <View className="bg-surface border border-border mb-2" style={{ ...cardShadow, borderRadius: 18, paddingVertical: 11, paddingHorizontal: 14 }}>
      <View className="flex-row items-center" style={{ gap: 11 }}>
        <Pressable onPress={onPressAvatar} disabled={!onPressAvatar}>
          <PlayerRatingWrap userId={userId} size={38}>
          {avatar ? (
            <Image source={{ uri: avatar }} style={{ width: 38, height: 38, borderRadius: 19 }} />
          ) : (
            <View className="items-center justify-center" style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: bg }}>
              <Text style={{ color: "#FFFFFF", fontSize: 12 }} className="font-extrabold">{initials}</Text>
            </View>
          )}
          </PlayerRatingWrap>
        </Pressable>
        <View className="flex-1">
          <Text className="text-ink font-bold" style={{ fontSize: 13.5 }} numberOfLines={1}>
            {name ?? "Player"}
          </Text>
          {/* Skill level and location are no longer asked for — shown only on
              older requests that still carry them. */}
          {skill || location ? (
            <Text className="text-muted mt-0.5" style={{ fontSize: 11.5 }} numberOfLines={1}>
              {[skill ? skillLevelLabel(skill) : null, location].filter(Boolean).join(" · ")}
            </Text>
          ) : null}
        </View>
        <Pressable onPress={onApprove} disabled={disabled || approveDisabled} style={{ opacity: disabled || approveDisabled ? 0.5 : 1 }}>
          <BrandPill label="Approve" kind="pri" />
        </Pressable>
        <Pressable onPress={onReject} disabled={disabled}>
          <BrandPill label="Reject" kind="line" />
        </Pressable>
      </View>
    </View>
  );
}

// ── screen ────────────────────────────────────────────────────────────────────

export default function GameDetailScreen() {
  const { params } = useRoute<DetailRoute>();
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const headerHeight = useDetailHeaderHeight();
  const userId = useAuthStore((s) => s.session?.user.id);
  const [codeCopied, setCodeCopied] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showSquadFillModal, setShowSquadFillModal] = useState(false);
  const [showAddManualPlayer, setShowAddManualPlayer] = useState(false);
  const [addingManualPlayer, setAddingManualPlayer] = useState(false);
  const [showInviteSquadModal, setShowInviteSquadModal] = useState(false);
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [seasonModalVisible, setSeasonModalVisible] = useState(false);
  const [seasonDraft, setSeasonDraft] = useState("");
  const updateGame = useUpdateGame();

  const squadFillSlots = useSquadFillGameSlots(params.gameId);
  const sendSquadInvite = useSendGameSquadInvite(params.gameId);
  const { data: squadInvites } = useGameSquadInvitesForGame(params.gameId);

  const { data: game, isLoading, error, refetch, isRefetching } = useGameDetail(params.gameId);
  // Team-based joining (create/join Team A or Team B) now applies to any
  // game with a team structure, not just real tournaments — regular games
  // created after this change default to 2 teams. "" keeps the query/
  // realtime subscription off while still loading or for old-style flat
  // regular games (see useTournamentTeams: both are no-ops on a falsy
  // gameId).
  const { data: tournamentTeams } = useTournamentTeams(game?.number_of_teams != null ? params.gameId : "");
  const { data: chatUnreadCount } = useGameChatUnreadCount(game?.id, userId);
  const joinGame = useJoinGame();
  const leaveGame = useLeaveGame();
  const cancelGame = useCancelGame();
  const { data: gameMatches } = useTournamentMatches(params.gameId);
  const approvePlayer = useApprovePlayer(params.gameId);
  const addManualPlayer = useAddManualGamePlayer(params.gameId);
  const rejectPlayer = useRejectPlayer(params.gameId);
  const removePlayer = useRemovePlayer(params.gameId);
  const { data: myGameInvite } = useMyPendingGameInvite(params.gameId, userId);
  const createInvite = useCreateGameInvite(params.gameId);
  const acceptInvite = useAcceptGameInvite(params.gameId);
  const declineInvite = useDeclineGameInvite(params.gameId);
  // A team invite (from "Invite Players"/"Fill with my Group" on a specific
  // team, see TournamentTeamsSection) — same "you're invited" banner
  // treatment as the game-level invite above, just for a specific team.
  const { data: myTeamInvite } = useMyPendingTeamInvite(params.gameId, userId);
  const acceptTeamInvite = useAcceptTeamInvite(params.gameId);
  const declineTeamInvite = useDeclineTeamInvite(params.gameId);
  const { isDismissed: isInviteDismissed, dismiss: dismissInvite } = useDismissedInvites();

  // Any team-based game (a tournament, or a regular game with Team A/Team
  // B) lives on the tabbed Hub — the same page its card opens. Notifications,
  // @mentions and other links that land here for one hop straight over to
  // it, so the user always sees the current details page.
  const isTeamBasedGame = game?.number_of_teams != null;
  useEffect(() => {
    if (isTeamBasedGame) navigation.replace("TournamentMatches", { gameId: params.gameId });
  }, [isTeamBasedGame, navigation, params.gameId]);

  if (isLoading || isTeamBasedGame) {
    return (
      <View className="flex-1 bg-app px-4 pt-4">
        <SkeletonDetailHeader />
      </View>
    );
  }

  if (error || !game) {
    return (
      <View className="flex-1 bg-app items-center justify-center px-6">
        <Text className="text-ink font-black mb-2" style={{ fontSize: 19 }}>Game not found</Text>
        <Pressable onPress={() => navigation.goBack()}>
          <Text className="text-primary font-medium">Go back</Text>
        </Pressable>
      </View>
    );
  }

  const joinedPlayers = game.game_players.filter((p) => p.status === "JOINED");
  const emptySlots = Math.max(0, game.max_players - joinedPlayers.length);
  const isFull = game.status === "FULL" || joinedPlayers.length >= game.max_players;

  const isCreator = game.creator_id === userId || (!!userId && (game.co_host_ids ?? []).includes(userId));
  const hostIds = [...new Set([game.creator_id, ...(game.co_host_ids ?? [])])];
  const myPlayerRecord = userId ? game.game_players.find((p) => p.user_id === userId && p.status === "JOINED") : null;
  const myPendingRecord = userId ? game.game_players.find((p) => p.user_id === userId && p.status === "PENDING") : null;
  const hasJoined = !!myPlayerRecord;
  const hasRequested = !!myPendingRecord;
  // Belt-and-suspenders: the DB-side cron job (expire_past_games) archives and
  // hard-deletes the game every 10 minutes, but this hides the join/leave CTA
  // immediately once the game's end time passes, without waiting on that job to run.
  const hasEnded = new Date(`${game.end_date ?? game.game_date}T${game.end_time}+05:00`).getTime() < Date.now();
  const isOpen = (game.status === "OPEN" || game.status === "FULL") && !hasEnded;
  const isCancelled = game.status === "CANCELLED";
  const pendingRequests = game.game_players.filter((p) => p.status === "PENDING");
  const isTournament = game.game_type === "TOURNAMENT";
  // True for real tournaments and for regular games created with the newer
  // team-based join flow (2 teams by default) — false only for old-style
  // regular games that still use the flat game_players join list.
  const isTeamBased = game.number_of_teams != null;
  // Team-based participation lives entirely in tournament_team_members, not
  // game_players — a team member never gets a game_players row, so
  // hasJoined alone would miss them for copy-ID/chat access.
  const isTournamentTeamMember = isTeamBased && !!userId && (tournamentTeams ?? []).some((t) => t.status !== "REJECTED" && t.tournament_team_members.some((m) => m.user_id === userId && m.status === "JOINED"));
  // Chat, specifically, only opens up once the host has actually approved the
  // member's team — being on a still-forming or awaiting-approval team isn't
  // "part of the game" yet.
  const isApprovedTournamentParticipant = isTeamBased && !!userId && (tournamentTeams ?? []).some((t) => t.status === "APPROVED" && t.tournament_team_members.some((m) => m.user_id === userId && m.status === "JOINED"));

  // "Book Venue" shows as soon as the game/tournament is created (as long as
  // it has a venue attached) — the host doesn't have to wait for every team
  // slot to fill first. Applies to any team-based game (tournaments, and
  // regular games created with the team flow).
  const hasLinkedVenue = !!game.venue_id;
  const hasCustomVenue = !!game.custom_venue_name;
  // A real (dropdown-picked) venue needs an actual booking — or, since
  // payment isn't integrated yet, counts as settled once the host has
  // messaged the venue on WhatsApp from its detail page (venue_contacted).
  // A manually typed venue has no venue record to book against, so it's
  // treated as already settled the moment it's set.
  const isVenueBooked = hasLinkedVenue ? !!game.booking_id || game.venue_contacted : hasCustomVenue;
  const showBookVenue = isTeamBased && isCreator && (hasLinkedVenue || hasCustomVenue);
  // "Cancel This Game/Tournament" stays visible alongside "Book Venue" until
  // the venue is actually booked (not hidden the moment a venue is merely
  // attached) — both now render inline under "Hosted by" rather than in a
  // fixed bottom bar, so there's no CTA-height padding to reserve for them.
  // Only a non-host viewer of a non-team-based game still gets a fixed
  // bottom bar (join/leave/request), which is what the scroll padding below
  // now reserves space for.
  const showsFixedBottomBar = isOpen && !isCreator && !isTeamBased;
  // Delete stays available until scoring starts on any match — not tied to
  // whether the venue was booked.
  const canDelete = isCreator && gameMatches !== undefined && canHostDeleteGame(game.status, gameMatches);

  const skillLabel = !game.skill_level ? "Any Level" : game.skill_level === "BEGINNER" ? "Beginner" : game.skill_level === "INTERMEDIATE" ? "Intermediate" : game.skill_level === "ADVANCED" ? "Advanced" : "Pro";
  const skillPillColor = game.skill_level ? GAME_SKILL_COLORS[game.skill_level] : colors.muted;

  const genderLabel = game.gender === "male" ? "Male Only" : game.gender === "female" ? "Female Only" : "Everyone";
  const genderPillColor = game.gender === "male" ? GENDER_COLORS.male : game.gender === "female" ? GENDER_COLORS.female : colors.primary;

  // "Request to Join" sends the request straight away — no extra sheet.
  const handleJoin = () => {
    if (!userId || joinGame.isPending) return;
    handleSubmitJoinRequest(null, "");
  };

  const handleSubmitJoinRequest = (skillLevel: Database["public"]["Enums"]["skill_level_type"] | null, location: string) => {
    if (!userId) return;
    joinGame.mutate(
      { gameId: game.id, userId, skillLevel, location },
      {
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send request. Try again.")),
      },
    );
  };

  const handleLeave = () => {
    if (!userId) return;
    Alert.alert("Leave Game", "Are you sure you want to leave?", [
      { text: "Stay", style: "cancel" },
      {
        text: "Leave",
        style: "destructive",
        onPress: () => {
          leaveGame.mutate(
            { gameId: game.id, userId },
            {
              onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not leave. Try again.")),
            },
          );
        },
      },
    ]);
  };

  const handleCancelRequest = () => {
    if (!userId) return;
    Alert.alert("Cancel Request", "Withdraw your request to join this game?", [
      { text: "Keep Request", style: "cancel" },
      {
        text: "Withdraw",
        style: "destructive",
        onPress: () => {
          leaveGame.mutate(
            { gameId: game.id, userId },
            {
              onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not withdraw. Try again.")),
            },
          );
        },
      },
    ]);
  };

  const handleApprove = (gamePlayerId: string, name: string | null) => {
    approvePlayer.mutate(gamePlayerId, {
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, `Could not approve ${name ?? "player"}.`)),
    });
  };

  const handleReject = (gamePlayerId: string, name: string | null) => {
    Alert.alert("Reject Request", `Reject ${name ?? "this player"}'s request to join?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Reject",
        style: "destructive",
        onPress: () => {
          rejectPlayer.mutate(gamePlayerId, {
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not reject request.")),
          });
        },
      },
    ]);
  };

  const handleRemove = (gamePlayerId: string, name: string | null) => {
    Alert.alert("Remove Player", `Remove ${name ?? "this player"} from the game? They won't be able to rejoin without sending a new request.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          removePlayer.mutate(gamePlayerId, {
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not remove player.")),
          });
        },
      },
    ]);
  };

  const handleCancel = () => {
    const noun = isTournament ? "tournament" : "game";
    Alert.alert(`Delete ${isTournament ? "Tournament" : "Game"}`, `This will delete the ${noun} for all ${isTournament ? "teams" : "players"}. This cannot be undone.`, [
      { text: "Keep", style: "cancel" },
      {
        text: `Delete ${isTournament ? "Tournament" : "Game"}`,
        style: "destructive",
        onPress: () => {
          cancelGame.mutate(game.id, {
            onSuccess: () => navigation.goBack(),
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not cancel.")),
          });
        },
      },
    ]);
  };

  const handleAcceptInvite = () => {
    if (!myGameInvite) return;
    acceptInvite.mutate(myGameInvite.id, {
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not accept invite.")),
    });
  };

  const handleDeclineInvite = () => {
    if (!myGameInvite) return;
    Alert.alert("Decline Invite", `Decline the invite to "${game.title}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Decline",
        style: "destructive",
        onPress: () =>
          declineInvite.mutate(myGameInvite.id, {
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not decline invite.")),
          }),
      },
    ]);
  };

  const handleAcceptTeamInvite = () => {
    if (!myTeamInvite) return;
    acceptTeamInvite.mutate(myTeamInvite.id, {
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not accept invite.")),
    });
  };

  const handleDeclineTeamInvite = () => {
    if (!myTeamInvite) return;
    Alert.alert("Decline Invite", `Decline the invite to join team "${myTeamInvite.tournament_teams?.name ?? ""}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Decline",
        style: "destructive",
        onPress: () =>
          declineTeamInvite.mutate(myTeamInvite.id, {
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not decline invite.")),
          }),
      },
    ]);
  };

  const handleCopyGameCode = async () => {
    await Clipboard.setStringAsync(game.game_code);
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 1500);
  };

  // Shared base for a "Set Location"/"Set Season" edit — UpdateGameParams
  // requires every field, so an edit here just carries the game's current
  // values through unchanged except for the one field being set.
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

  const handleSaveSeason = () => {
    updateGame.mutate({ ...buildUpdateBase(), season: seasonDraft.trim() || null });
    setSeasonModalVisible(false);
  };

  const isBusy = joinGame.isPending || leaveGame.isPending || cancelGame.isPending;
  const isApprovingOrRejecting = approvePlayer.isPending || rejectPlayer.isPending || removePlayer.isPending;

  const sportIconInfo = game.sports?.name ? getSportIcon(game.sports.name) : null;

  return (
    <View className="flex-1 bg-app">
      {/* Hero (brandbook): court illustration with the sport cut-out,
          glass buttons, tag chips and the condensed title. */}
      <View style={{ borderBottomLeftRadius: 26, borderBottomRightRadius: 26, overflow: "hidden", backgroundColor: "#0B0B14" }}>
        {game.cover_url ? <CoverImageBackdrop uri={game.cover_url} /> : <BrandCourtArt sport={game.sports?.name} />}
        <LinearGradient
          colors={["rgba(11,11,20,0.25)", "rgba(11,11,20,0.35)", "rgba(11,11,20,0.92)"]}
          locations={[0, 0.45, 1]}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        />
        <View style={{ paddingTop: insets.top + 10, paddingBottom: 20, paddingHorizontal: 16, minHeight: headerHeight, justifyContent: "space-between" }}>
          <View className="flex-row items-center" style={{ gap: 8 }}>
            <BrandIconButton onPress={() => navigation.goBack()} style={{ backgroundColor: "rgba(11,11,20,0.55)" }} />
            <View className="flex-1" />
            {isCreator && !isTeamBased && !isCancelled && !hasEnded && (
              <BrandIconButton icon="person-add-outline" accessibilityLabel="Invite players" onPress={() => setShowInviteModal(true)} style={{ backgroundColor: "rgba(11,11,20,0.55)" }} />
            )}
            {isCreator && !isTeamBased && !isCancelled && !hasEnded && (
              <BrandIconButton icon="people-outline" accessibilityLabel="Invite a group" onPress={() => setShowInviteSquadModal(true)} style={{ backgroundColor: "rgba(11,11,20,0.55)" }} />
            )}
            {(isCreator || hasJoined || isApprovedTournamentParticipant) && (
              <Pressable
                onPress={() =>
                  navigation.navigate("GameChat", {
                    gameId: game.id,
                    gameTitle: game.title,
                    isTournament,
                    sportName: game.sports?.name,
                  })
                }
                accessibilityLabel="Open chat"
                className="items-center justify-center"
                style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: "rgba(11,11,20,0.55)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" }}
              >
                <ChatIcon size={20} unreadCount={chatUnreadCount} />
              </Pressable>
            )}
          </View>

          <View>
            <View className="flex-row items-center flex-wrap" style={{ gap: 6, marginBottom: 8 }}>
              {(() => {
                const tag = isCancelled ? { label: "Cancelled", bg: "#E11D48" } : hasEnded ? { label: "Ended", bg: "#5E5E73" } : isFull ? { label: "Full", bg: "#B45309" } : { label: "Open", bg: "#15803D" };
                const chips = [
                  { label: dayLabel(game.game_date), bg: timeBadgeColor(game.start_time) },
                  tag,
                  ...(game.sports?.name ? [{ label: game.sports.name, bg: "rgba(11,11,20,0.7)" }] : []),
                  ...(isTournament ? [{ label: "Tournament", bg: colors.blaze }] : []),
                ];
                return chips.map((c) => (
                  <View key={c.label} style={{ height: 20, paddingHorizontal: 7, borderRadius: 6, backgroundColor: c.bg, justifyContent: "center", borderWidth: c.bg.startsWith("rgba") ? 1 : 0, borderColor: "rgba(255,255,255,0.25)" }}>
                    {c.bg === colors.blaze ? <SunsetBackdrop radius={6} /> : null}
                    <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 12, letterSpacing: 1.1, textTransform: "uppercase", color: c.bg === colors.blaze ? "#0B0B14" : "#FFFFFF" }}>{c.label}</Text>
                  </View>
                ));
              })()}
            </View>
            <Text numberOfLines={2} style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 36, lineHeight: 34, color: "#FFFFFF", textTransform: "uppercase", paddingTop: 4 }}>
              {game.title}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: showsFixedBottomBar ? 120 : 40 }}
        refreshControl={<PullToRefresh refreshing={isRefetching} onRefresh={refetch} />}
      >
        {/* Pending host invite — shown regardless of game_type, since the
            normal bottom join CTA is hidden entirely for a tournament
            non-host (joining a tournament happens via a team below instead). */}
        {myGameInvite && !isInviteDismissed(myGameInvite.id) && (
          <View className="mx-5 mt-5 bg-blue-50 border border-blue-200 rounded-2xl p-4">
            <View className="flex-row items-start">
              <Text className="text-ink font-semibold text-sm mb-1 flex-1 pr-2">
                {myGameInvite.profiles?.full_name ?? "The host"} invited you to {isTournament ? "this tournament" : "this game"}
              </Text>
              <Pressable onPress={() => dismissInvite(myGameInvite.id)} hitSlop={8} className="-mt-1 -mr-1 p-1">
                <Ionicons name="close" size={18} color={colors.muted} />
              </Pressable>
            </View>
            <Text className="text-muted text-xs mb-3">{isTeamBased ? "Accept to let them know you're in, then join a team below." : "Accept to join instantly — no approval needed."}</Text>
            <View className="flex-row" style={{ gap: 8 }}>
              <Pressable onPress={handleDeclineInvite} disabled={declineInvite.isPending || acceptInvite.isPending} className="flex-1 border border-danger rounded-lg py-2.5 items-center">
                <Text className="text-danger font-semibold text-sm">Decline</Text>
              </Pressable>
              <Pressable onPress={handleAcceptInvite} disabled={declineInvite.isPending || acceptInvite.isPending} className="flex-1">
                <GradientFill className="rounded-lg py-2.5 items-center">
                  {acceptInvite.isPending ? <ActivityIndicator size="small" color="white" /> : <Text className="text-jazba-white font-semibold text-sm">Accept</Text>}
                </GradientFill>
              </Pressable>
            </View>
          </View>
        )}

        {/* Pending team invite — from "Invite Players"/"Fill with my Group"
            on a specific team (see TournamentTeamsSection). Accepting joins
            that team directly, no further action needed. */}
        {myTeamInvite && !isInviteDismissed(myTeamInvite.id) && (
          <View className="mx-5 mt-5 bg-blue-50 border border-blue-200 rounded-2xl p-4">
            <View className="flex-row items-start">
              <Text className="text-ink font-semibold text-sm mb-1 flex-1 pr-2">
                {myTeamInvite.profiles?.full_name ?? "A host"} invited you to join team "{myTeamInvite.tournament_teams?.name ?? "a team"}" in this {isTournament ? "tournament" : "game"}
              </Text>
              <Pressable onPress={() => dismissInvite(myTeamInvite.id)} hitSlop={8} className="-mt-1 -mr-1 p-1">
                <Ionicons name="close" size={18} color={colors.muted} />
              </Pressable>
            </View>
            <Text className="text-muted text-xs mb-3">Accept to join the team instantly — no approval needed.</Text>
            <View className="flex-row" style={{ gap: 8 }}>
              <Pressable onPress={handleDeclineTeamInvite} disabled={declineTeamInvite.isPending || acceptTeamInvite.isPending} className="flex-1 border border-danger rounded-lg py-2.5 items-center">
                <Text className="text-danger font-semibold text-sm">Decline</Text>
              </Pressable>
              <Pressable onPress={handleAcceptTeamInvite} disabled={declineTeamInvite.isPending || acceptTeamInvite.isPending} className="flex-1">
                <GradientFill className="rounded-lg py-2.5 items-center">
                  {acceptTeamInvite.isPending ? <ActivityIndicator size="small" color="white" /> : <Text className="text-jazba-white font-semibold text-sm">Accept</Text>}
                </GradientFill>
              </Pressable>
            </View>
          </View>
        )}

        {/* Game info — card, collapsed behind a dropdown by default;
            tapping the header reveals it. */}
        <View className="px-3.5 mt-5">
          <View className="bg-surface rounded-2xl px-4" style={cardShadow}>
          <Pressable onPress={() => setDetailsExpanded((v) => !v)} className="flex-row items-center py-4" style={{ gap: 12 }}>
            <View
              className="items-center justify-center rounded-full"
              style={{ width: 40, height: 40, backgroundColor: colors.primaryLight }}
            >
              <Ionicons name="document-text-outline" size={19} color={colors.primaryDark} />
            </View>
            <View className="flex-1">
              <View className="flex-row items-center" style={{ gap: 6 }}>
                <Text className="text-ink font-bold text-base">{isTournament ? "Tournament Details" : "Game Details"}</Text>
                <BlinkingEyeIcon size={16} />
              </View>
              <Text className="text-muted text-xs mt-0.5">
                View {isTournament ? "complete tournament information" : "complete game information"}
              </Text>
            </View>
            <Ionicons name={detailsExpanded ? "chevron-up" : "chevron-down"} size={18} color={colors.muted} />
          </Pressable>
          {detailsExpanded && (
            <View className="pb-1" style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
              {/* The ID/code is only meaningful (and only shown) to people
                  already in the game/tournament — an unjoined visitor has
                  nothing to do with it and shouldn't see it at all. */}
              {(isCreator || hasJoined || isTournamentTeamMember) && (
                <InfoRow
                  icon="pricetag-outline"
                  label={isTournament ? "Tournament ID" : "Game ID"}
                  value={game.game_code}
                  action={
                    <Pressable onPress={handleCopyGameCode} hitSlop={8}>
                      <BrandPill label={codeCopied ? "Copied" : "Copy"} kind="soft" />
                    </Pressable>
                  }
                />
              )}
              {isTournament && game.end_date && game.end_date !== game.game_date ? (
                <>
                  <InfoRow icon="calendar-outline" label="Dates" value={formatDateRangeFull(game.game_date, game.end_date)} />
                  {game.daily_hours ? (
                    <InfoRow
                      icon="time-outline"
                      label="Daily Time"
                      value={`${formatTime(game.game_date, game.start_time)} – ${formatTime(game.game_date, `${addMinutesWithOverflow(game.start_time.slice(0, 5), game.daily_hours * 60).time}:00`)}`}
                    />
                  ) : (
                    <InfoRow icon="time-outline" label="Daily Start Time" value={formatTime(game.game_date, game.start_time)} />
                  )}
                </>
              ) : (
                <>
                  <InfoRow
                    icon="calendar-outline"
                    label="Date"
                    value={formatDateFull(game.game_date)}
                    badge={{
                      label: dayLabel(game.game_date),
                      color: timeBadgeColor(game.start_time),
                    }}
                  />
                  <InfoRow icon="time-outline" label="Time" value={`${formatTime(game.game_date, game.start_time)} – ${formatTime(game.game_date, game.end_time)}`} />
                </>
              )}
              {game.venues || game.custom_venue_name ? (
                <InfoRow
                  icon="location-outline"
                  label="Venue"
                  value={game.venues ? `${game.venues.name}${game.venues.city ? `, ${game.venues.city}` : ""}` : (game.custom_venue_name as string)}
                  onPress={isTournament && isCreator ? () => setLocationModalVisible(true) : undefined}
                />
              ) : (
                isTournament && (
                  <InfoRow
                    icon="location-outline"
                    label="Venue"
                    value="Set Location"
                    valueColor={isCreator ? colors.primary : colors.muted}
                    onPress={isCreator ? () => setLocationModalVisible(true) : undefined}
                  />
                )
              )}
              {isTournament && (
                <InfoRow
                  icon="calendar-number-outline"
                  label="Season"
                  value={game.season ? `Season ${game.season}` : "Set Season"}
                  valueColor={game.season ? undefined : isCreator ? colors.primary : colors.muted}
                  onPress={
                    isCreator
                      ? () => {
                          setSeasonDraft(game.season ?? String(new Date().getFullYear()));
                          setSeasonModalVisible(true);
                        }
                      : undefined
                  }
                />
              )}
              <InfoRow icon="speedometer-outline" label="Skill Level" value={skillLabel} pillColor={skillPillColor} />
              <InfoRow icon="people-outline" label="Open To" value={genderLabel} pillColor={genderPillColor} />
              {!isTeamBased && <InfoRow icon="person-outline" label="Team Size" value={`${Math.floor(game.max_players / 2)} players per team (2 teams)`} />}
              <InfoRow
                icon="cash-outline"
                label={isTournament ? "Entry Fee Per Team" : "Entry Fee Per Person"}
                value={game.entry_fee > 0 ? `Rs ${game.entry_fee.toLocaleString()} (pay at venue)` : "Free"}
                pillColor={game.entry_fee > 0 ? undefined : colors.primary}
                divider={false}
              />
            </View>
          )}
          </View>
        </View>

        {/* Payment details + receipts (only when the host added payment details). */}
        <PaymentSection
          entityType="game"
          entityId={game.id}
          viewerKey={[
            hasJoined,
            hasRequested,
            ...(tournamentTeams ?? []).flatMap((t) => t.tournament_team_members.filter((m) => m.user_id === userId).map((m) => `${t.id}:${m.status}`)),
          ].join("|")}
        />

        {/* Description */}
        {!!game.description && (
          <View className="px-3.5 mt-6">
            <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, padding: 14 }}>
              <Text className="text-ink font-black" style={{ fontSize: 17 }}>About</Text>
              <Text className="text-ink mt-1.5" style={{ fontSize: 13, lineHeight: 19 }}>{game.description}</Text>
            </View>
          </View>
        )}

        {/* Players (old-style flat regular games) / Teams (tournaments and
            team-based regular games) */}
        {isTeamBased ? (
          <TournamentTeamsSection game={game} isGameHost={isCreator} />
        ) : (
          <>
            <View className="px-3.5 mt-6">
              <View className="flex-row items-center mb-3" style={{ gap: 7 }}>
                <Ionicons name="people" size={17} color={colors.primaryDark} />
                <Text className="text-ink font-black" style={{ fontSize: 18.5 }}>Players</Text>
              </View>
              <View className="bg-surface border border-border mb-3" style={{ ...cardShadow, borderRadius: 18, padding: 14 }}>
              <View className="flex-row items-center justify-between">
                <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 26 }}>
                  {joinedPlayers.length} / {game.max_players}
                </Text>
                {emptySlots > 0 ? (
                  <BrandPill label={`${emptySlots} spot${emptySlots !== 1 ? "s" : ""} left`} kind="soft" />
                ) : (
                  <BrandPill label="Full" kind="mute" />
                )}
              </View>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceRaised, marginTop: 10, marginBottom: 14, overflow: "hidden" }}>
                <LinearGradient
                  colors={colors.sunset}
                  locations={colors.sunsetLocations}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={{ height: 6, width: `${Math.min(100, Math.round((joinedPlayers.length / Math.max(1, game.max_players)) * 100))}%` }}
                />
              </View>
              <View className="flex-row flex-wrap" style={{ rowGap: 12 }}>
                {joinedPlayers.map((p) => (
                  <PlayerAvatar
                    key={p.id}
                    userId={p.user_id}
                    name={p.profiles?.full_name ?? p.manual_name ?? null}
                    avatar={p.profiles?.avatar ?? null}
                    isManual={!p.user_id}
                    isCreator={p.user_id === game.creator_id}
                    onRemove={isCreator && (!p.user_id || !hostIds.includes(p.user_id)) && !isApprovingOrRejecting ? () => handleRemove(p.id, p.profiles?.full_name ?? p.manual_name ?? null) : undefined}
                    onPressAvatar={p.user_id ? () => navigation.navigate("PlayerProfile", { userId: p.user_id as string }) : undefined}
                  />
                ))}
                {Array.from({ length: Math.min(emptySlots, 8) }).map((_, i) => (
                  <EmptySlot key={`empty-${i}`} />
                ))}
              </View>
              </View>
              {emptySlots > 0 && !isCancelled && !hasEnded && (
                <BrandButton label="Fill Open Spots With My Group" kind="out" icon="people-outline" small onPress={() => setShowSquadFillModal(true)} style={{ marginBottom: 8 }} />
              )}
              {isCreator && emptySlots > 0 && !isCancelled && !hasEnded && (
                <BrandButton label="Add Player Manually" kind="out" icon="add" small onPress={() => setShowAddManualPlayer(true)} style={{ marginBottom: 8 }} />
              )}
            </View>

            {/* Pending join requests — host only */}
            {isCreator && pendingRequests.length > 0 && (
              <View className="px-3.5 mt-6">
                <View className="flex-row items-center mb-3" style={{ gap: 7 }}>
                  <Ionicons name="megaphone-outline" size={17} color={colors.primaryDark} />
                  <Text className="text-ink font-black" style={{ fontSize: 18.5 }}>Join Requests ({pendingRequests.length})</Text>
                </View>
                <BrandNote>Approve players before they're added to the game.</BrandNote>
                {pendingRequests.map((p) => (
                  <PendingRequestRow key={p.id} userId={p.user_id} name={p.profiles?.full_name ?? null} avatar={p.profiles?.avatar ?? null} skill={p.skill_level} location={p.location} disabled={isApprovingOrRejecting} approveDisabled={isFull || isCancelled || hasEnded} onApprove={() => handleApprove(p.id, p.profiles?.full_name ?? null)} onReject={() => handleReject(p.id, p.profiles?.full_name ?? null)} onPressAvatar={p.user_id ? () => navigation.navigate("PlayerProfile", { userId: p.user_id as string }) : undefined} />
                ))}
                {isFull && <Text className="text-orange-600 text-xs mt-2">Game is full — reject remaining requests or remove a player to approve more.</Text>}
                {!isFull && (isCancelled || hasEnded) && <Text className="text-orange-600 text-xs mt-2">This game has ended — you can no longer approve new players, but you can still reject requests.</Text>}
              </View>
            )}
          </>
        )}

        {/* Host */}
        <View className="px-3.5 mt-6 flex-row items-center" style={{ gap: 12 }}>
          <View className="flex-row items-center" style={{ gap: 6 }}>
            {(game.hosts?.length ? game.hosts : game.profiles ? [game.profiles] : []).map((host) => (
              <Pressable key={host.id} onPress={() => navigation.navigate("PlayerProfile", { userId: host.id })}>
                <PlayerRatingWrap userId={host.id} size={40}>
                {host.avatar ? (
                  <Image source={{ uri: host.avatar }} className="w-10 h-10 rounded-full bg-primary-light" />
                ) : (
                  <View className="w-10 h-10 rounded-full bg-primary-light items-center justify-center">
                    <Text className="text-primary font-bold">{(host.full_name ?? "?").charAt(0).toUpperCase()}</Text>
                  </View>
                )}
                </PlayerRatingWrap>
              </Pressable>
            ))}
          </View>
          <View className="flex-1">
            <Text className="text-ink font-semibold text-sm" numberOfLines={2}>
              <Text className="text-muted">Hosted by: </Text>
              {(game.hosts?.length ? game.hosts : game.profiles ? [game.profiles] : [])
                .map((host) => host.full_name ?? "Unknown")
                .join(", ") || "Unknown"}
            </Text>
          </View>
        </View>

        {/* Host management — Book Venue / Cancel — sits right under "Hosted
            by" instead of pinned to the bottom of the screen, so it scrolls
            with the rest of the details instead of floating over them. */}
        {((isCreator && isOpen && showBookVenue) || canDelete) && (
          <View className="px-3.5 mt-4">
            {cancelGame.isPending ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <>
                {isOpen && showBookVenue && (
                  <Pressable
                    onPress={() => {
                      if (isVenueBooked) return;
                      navigation.navigate("VenueDetail", { venueId: game.venue_id!, forGameId: game.id });
                    }}
                    disabled={isVenueBooked}
                    className="mb-3"
                    style={isVenueBooked ? undefined : primaryButtonShadow}
                  >
                    {isVenueBooked ? (
                      <BrandButton label="Venue Booked" kind="mute" disabled />
                    ) : (
                      <BrandButton label="Book Venue" kind="soft" icon="calendar-outline" onPress={() => navigation.navigate("VenueDetail", { venueId: game.venue_id!, forGameId: game.id })} />
                    )}
                  </Pressable>
                )}
                {/* A typed-in location is "booked" from creation, but nothing was
                  actually reserved — the host can still call the game off. */}
              {canDelete && (
                  <BrandButton label={`Delete This ${isTournament ? "Tournament" : "Game"}`} kind="dan" onPress={handleCancel} />
                )}
              </>
            )}
          </View>
        )}
      </ScrollView>

      {/* CTA — joiner actions only now (host management moved inline above,
          under "Hosted by"). For team-based games (tournaments, and regular
          games created with the team flow), non-host actions (create/join a
          team) live inline in TournamentTeamsSection instead of here. */}
      {showsFixedBottomBar && (
        <View className="absolute bottom-0 left-0 right-0 bg-app px-3.5 pt-3 pb-3">
          {isBusy ? (
            <ActivityIndicator color={colors.primary} />
          ) : hasJoined ? (
            <BrandButton label="Leave Game" kind="dan" onPress={handleLeave} />
          ) : hasRequested ? (
            <View style={{ gap: 8 }}>
              <BrandButton label="Request Sent — Awaiting Host Approval" kind="soft" disabled />
              <BrandButton label="Cancel Request" kind="dan" onPress={handleCancelRequest} />
            </View>
          ) : isFull ? (
            <BrandButton label="Game is Full" kind="mute" disabled />
          ) : (
            <BrandButton
              label={game.entry_fee > 0 ? `Request to Join · Rs ${game.entry_fee.toLocaleString()}` : "Request to Join"}
              icon="flash"
              onPress={handleJoin}
            />
          )}
        </View>
      )}


      <LocationChoiceModal
        visible={locationModalVisible}
        onClose={() => setLocationModalVisible(false)}
        sportId={game.sport_id}
        onConfirm={handleConfirmLocation}
      />

      <Modal visible={seasonModalVisible} animationType="fade" transparent onRequestClose={() => setSeasonModalVisible(false)}>
        <View className="flex-1 items-center justify-center px-6" style={{ backgroundColor: "rgba(0,0,0,0.45)" }}>
          <View className="w-full rounded-3xl p-5 bg-surface" style={{ maxWidth: 380, ...cardShadow }}>
            <Text className="text-ink font-extrabold mb-3" style={{ fontSize: 18 }}>Season / Year</Text>
            <TextInput
              value={seasonDraft}
              onChangeText={setSeasonDraft}
              placeholder="e.g. 2026"
              placeholderTextColor={colors.muted}
              keyboardType="number-pad"
              maxLength={9}
              className="rounded-2xl px-4 text-ink"
              style={{ borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.background, height: 48, fontSize: 15 }}
            />
            <View className="flex-row justify-end mt-4" style={{ gap: 20 }}>
              <Pressable onPress={() => setSeasonModalVisible(false)} hitSlop={8}>
                <Text className="text-muted font-bold text-sm">Cancel</Text>
              </Pressable>
              <Pressable onPress={handleSaveSeason} hitSlop={8}>
                <Text className="text-primary font-bold text-sm">Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {!isTeamBased && (
        <InviteUsersModal
          visible={showInviteModal}
          onClose={() => setShowInviteModal(false)}
          title={`Invite Players · ${game.title}`}
          excludeIds={[...hostIds, ...game.game_players.map((p) => p.user_id).filter((id): id is string => !!id)]}
          onInvite={async (user) => {
            if (!userId) return;
            await createInvite.mutateAsync({
              invitedUserId: user.id,
              invitedBy: userId,
            });
          }}
        />
      )}

      {!isTeamBased && (
        <SquadFillModal
          visible={showSquadFillModal}
          onClose={() => setShowSquadFillModal(false)}
          userId={userId}
          requiredCount={emptySlots}
          submitting={squadFillSlots.isPending}
          title="Fill Open Spots With Your Group"
          onSubmit={(squadId, memberUserIds) => {
            squadFillSlots.mutate(
              { squadId, memberUserIds },
              {
                onSuccess: () => setShowSquadFillModal(false),
                onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not join the game.")),
              },
            );
          }}
        />
      )}

      {isCreator && !isTeamBased && (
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
                Alert.alert(
                  "Some Players Weren't Added",
                  `Added ${addedCount} of ${players.length} player(s). ${getFriendlyErrorMessage(err, "Could not add the rest.")}`
                );
                setShowAddManualPlayer(false);
              } else {
                Alert.alert("Error", getFriendlyErrorMessage(err, "Could not add the player(s)."));
              }
            } finally {
              setAddingManualPlayer(false);
            }
          }}
        />
      )}

      {isCreator && !isTeamBased && (
        <InviteSquadModal
          visible={showInviteSquadModal}
          onClose={() => setShowInviteSquadModal(false)}
          submitting={sendSquadInvite.isPending}
          title="Invite a Group"
          alreadyInvitedSquadIds={(squadInvites ?? []).map((i) => i.squad_id)}
          onInvite={(squadId, squadName) => {
            if (!userId) return;
            sendSquadInvite.mutate(
              { squadId, invitedBy: userId },
              {
                onSuccess: () => Alert.alert("Invited", `Invite sent to "${squadName}".`),
                onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send invite.")),
              },
            );
          }}
        />
      )}
    </View>
  );
}
