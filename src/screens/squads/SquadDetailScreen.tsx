import { cancelScheduledFixturesForSquad } from "../../lib/api/teamChallenges";
import { useDetailHeaderHeight } from "../../lib/detailHeader";
import ShareButton from "../../components/ShareButton";
import { buildSquadShareUrl, shareWithLink } from "../../lib/shareLinks";
import PaymentSection from "../../components/PaymentSection";
import PaymentStar from "../../components/PaymentStar";
import { usePlayerRatingLabel } from "../../hooks/usePlayerRating";
import LifecycleStatusPill, { scheduleLifecycle } from "../../components/LifecycleStatusPill";
import { usePaymentStatusMap } from "../../hooks/usePaymentReceipts";
import PullToRefresh from "../../components/PullToRefresh";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandCourtArt } from "../../components/BrandSportVisual";
import CoverImageBackdrop from "../../components/CoverImageBackdrop";
import { BrandPill } from "../../components/HomeWideCards";
import { BrandButton } from "../../components/BrandForm";
import { View, Text, ScrollView, Pressable, Alert, ActivityIndicator, Modal, Switch } from "react-native";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useIsFocused, useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Clipboard from "expo-clipboard";
import {
  useSquadDetail,
  useJoinSquad,
  useLeaveSquad,
  useDisbandSquad,
  useApproveMember,
  useRejectMember,
  useRemoveMember,
  useSetSquadJoinBlocked,
  useSetMemberHost,
  useUpdateSquad,
  useTeamChallenges,
  useConfirmCancelChallengeTo,
} from "../../hooks/useSquads";
import LocationMapPicker from "../../components/LocationMapPicker";
import { reverseGeocodeViaNominatim } from "../../lib/locationPicker";
import { useSquadChatUnreadCount } from "../../hooks/useSquadMessages";
import { useSquadFollowState, useToggleSquadFollow } from "../../hooks/useSquadFollows";
import { usePendingSquadInvites, useRespondToSquadInvite, useMyOwnedSquads } from "../../hooks/useSquadTeamFill";
import { fetchTeamInviteAddTeamParams, type GameSquadInviteWithGame } from "../../lib/api/squadTeamFill";
import {
  useMyPendingSquadInvite,
  useCreateSquadInvite,
  useAcceptSquadInvite,
  useDeclineSquadInvite,
} from "../../hooks/useInvites";
import { useAuthStore } from "../../store/authStore";
import { useProfileStore } from "../../store/profileStore";
import { colors, primaryButtonShadow, cardShadow } from "../../constants/theme";
import GradientFill from "../../components/GradientFill";
import { PillRow } from "../../components/GameFormControls";
import type { SquadsStackParamList } from "../../navigation/SquadsStackNavigator";
import InviteUsersModal from "../../components/InviteUsersModal";
import AddMemberByIdModal from "../../components/AddMemberByIdModal";
import AddManualMemberModal from "../../components/AddManualMemberModal";
import ManualPlayerEmailModal from "../../components/ManualPlayerEmailModal";
import { useSquadManualMembers, useAddManualSquadMember, useRemoveManualSquadMember } from "../../hooks/useManualPlayers";
import TeamManagerRequiredModal from "../../components/challenges/TeamManagerRequiredModal";
import TeamChallengeComposerModal from "../../components/challenges/TeamChallengeComposerModal";
import type { SquadListItem } from "../../lib/api/squads";
import SquadTeamTabBar, { type SquadTeamTab } from "../../components/SquadTeamTabBar";
import SquadTeamOverview from "../../components/SquadTeamOverview";
import SquadTeamPlayers from "../../components/SquadTeamPlayers";
import SquadTeamMatches from "../../components/SquadTeamMatches";
import SquadTeamTournaments from "../../components/SquadTeamTournaments";
import SquadTeamStatistics from "../../components/SquadTeamStatistics";
import SquadTeamCompare from "../../components/SquadTeamCompare";
import SquadTeamRatingCard from "../../components/SquadTeamRatingCard";
import { classifySportKind } from "../../lib/genericSportStats";
import ChatIcon from "../../components/ChatIcon";
import { SkeletonDetailHeader } from "../../components/Skeleton";
import type { Database } from "../../types/database.types";
import { SQUAD_SKILL_COLORS, GENDER_COLORS } from "../../lib/badgeColors";
import { getSportIcon } from "../../lib/sportIcons";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { useDismissedInvites } from "../../lib/useDismissedInvites";
import { hasSquadEnded } from "../../lib/api/squads";
import { challengeFormatsForSport } from "../../lib/teamChallengeFormats";
import { addMinutesWithOverflow, addDays, diffMinutes, dailyHoursForWindow } from "../../lib/gameFormHelpers";
import SelectTimeRangeModal from "../../components/SelectTimeRangeModal";
import EditDescriptionModal from "../../components/EditDescriptionModal";
import { PlayerRatingWrap } from "../../components/RatingBadge";

type DetailRoute = RouteProp<SquadsStackParamList, "SquadDetail">;
type Nav = NativeStackNavigationProp<SquadsStackParamList, "SquadDetail">;

// ── helpers ───────────────────────────────────────────────────────────────────

function skillLabel(skill: string | null): string {
  if (!skill) return "Any Level";
  return skill.charAt(0).toUpperCase() + skill.slice(1);
}

// Training camp only — same formatters TournamentHubScreen/EventDetailScreen
// use for their own date range/time range.
function formatDateOnly(iso: string): string {
  return new Date(iso).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });
}

// A training camp created before this feature existed has no start_date at
// all — same "give it today" fallback CreateSquadScreen defaults a brand
// new one to, so "Select Time" still has a real date to anchor to instead
// of silently no-opping.
function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function formatTime(dateStr: string, timeStr: string): string {
  return new Date(`${dateStr}T${timeStr}+05:00`).toLocaleTimeString("en-PK", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

// ── sub-components ────────────────────────────────────────────────────────────

function MemberAvatar({
  userId,
  name,
  avatar,
  isOwner,
  isHost,
  onOpenMenu,
  onPressAvatar,
  paymentStatus,
}: {
  // The player shown (for their rating badge).
  userId?: string | null;
  paymentStatus?: "pending" | "approved" | "rejected" | null;
  name: string | null;
  avatar: string | null;
  isOwner: boolean;
  isHost?: boolean;
  // Opens the "Remove Member" / "Make Group Host" picker — only passed for
  // members a host/owner is actually allowed to manage (never the owner's
  // own row).
  onOpenMenu?: () => void;
  // Opens that member's player profile — a separate tap target from the
  // menu button above, so managing a member and viewing their profile never
  // collide.
  onPressAvatar?: () => void;
}) {
  const initials = (name ?? "?").charAt(0).toUpperCase();
  return (
    <View className="items-center" style={{ width: 64 }}>
      <Pressable onPress={onPressAvatar} disabled={!onPressAvatar}>
        <PlayerRatingWrap userId={userId} size={48}>
        {avatar ? (
          <Image source={{ uri: avatar }} className="w-12 h-12 rounded-full bg-primary-light" />
        ) : (
          <View className="w-12 h-12 rounded-full bg-primary-light items-center justify-center">
            <Text className="text-primary font-bold text-base">{initials}</Text>
          </View>
        )}
        </PlayerRatingWrap>
        <PaymentStar status={paymentStatus} size={12} style={{ right: undefined, left: -5, top: -5 }} />
        {onOpenMenu && (
          <Pressable
            onPress={onOpenMenu}
            hitSlop={8}
            className="absolute -top-1 -right-1 bg-surface rounded-full w-5 h-5 items-center justify-center border border-border"
            style={{
              shadowColor: "#0F172A",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.12,
              shadowRadius: 3,
              elevation: 2,
            }}
          >
            <Ionicons name="ellipsis-vertical" size={11} color={colors.ink} />
          </Pressable>
        )}
      </Pressable>
      {isOwner ? (
        <GradientFill className="rounded-full px-1.5 py-0.5 mt-1">
          <Text className="text-jazba-white text-xs font-medium">Captain</Text>
        </GradientFill>
      ) : isHost ? (
        <GradientFill className="rounded-full px-1.5 py-0.5 mt-1">
          <Text className="text-jazba-white text-xs font-medium">Host</Text>
        </GradientFill>
      ) : null}
      <Text className="text-muted text-xs mt-1 text-center" numberOfLines={1}>
        {(name ?? "Member").split(" ")[0]}
      </Text>
    </View>
  );
}

// Same dashed placeholder GameDetailScreen shows for an unfilled player slot.
function EmptySlot() {
  return (
    <View className="items-center" style={{ width: 64 }}>
      <View className="w-12 h-12 rounded-full border-2 border-dashed border-border items-center justify-center">
        <Ionicons name="add" size={20} color={colors.border} />
      </View>
      <Text className="text-border text-xs mt-1">Open</Text>
    </View>
  );
}

// Unlike a game join request (name + avatar only), a squad join request also
// shows the requester's profile rating and where the request was sent from
// so the captain can judge fit before approving.
function SquadPendingRequestRow({
  userId,
  name,
  avatar,
  location,
  onApprove,
  onReject,
  onPressAvatar,
  disabled,
}: {
  userId: string;
  name: string | null;
  avatar: string | null;
  location: string | null;
  onApprove: () => void;
  onReject: () => void;
  onPressAvatar?: () => void;
  disabled: boolean;
}) {
  const rating = usePlayerRatingLabel(userId);
  const initials = (name ?? "?").charAt(0).toUpperCase();
  return (
    <View className="py-3 border-b border-border">
      <View className="flex-row items-center" style={{ gap: 12 }}>
        <Pressable onPress={onPressAvatar} disabled={!onPressAvatar}>
          <PlayerRatingWrap userId={userId} size={40}>
          {avatar ? (
            <Image source={{ uri: avatar }} className="w-10 h-10 rounded-full bg-primary-light" />
          ) : (
            <View className="w-10 h-10 rounded-full bg-primary-light items-center justify-center">
              <Text className="text-primary font-bold">{initials}</Text>
            </View>
          )}
          </PlayerRatingWrap>
        </Pressable>
        <View className="flex-1">
          <Text className="text-ink font-medium text-sm" numberOfLines={1}>
            {name ?? "Player"}
          </Text>
          <Text className="text-muted text-xs mt-0.5" numberOfLines={1}>
            {`★ ${rating ?? "–"} rating`}{location ? ` · ${location}` : ""}
          </Text>
        </View>
        <Pressable
          onPress={onReject}
          disabled={disabled}
          className="border border-border rounded-[10px] px-3 py-1.5"
        >
          <Text className="text-muted" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase" }}>Reject</Text>
        </Pressable>
        <Pressable onPress={onApprove} disabled={disabled}>
          <GradientFill className="rounded-[10px] px-3 py-1.5">
            <Text className="text-jazba-white" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase" }}>Approve</Text>
          </GradientFill>
        </Pressable>
      </View>
    </View>
  );
}

// A danger-tinted action row — icon chip, title/subtitle, a trailing control
// (switch or chevron) — used for both "Block New Join Requests" and
// "Delete This {screenLabel}" on the Manage tab, same card style Event's own
// Manage tab uses.
function ManageActionRow({
  icon,
  title,
  subtitle,
  right,
  onPress,
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  right: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className="flex-row items-center border border-border rounded-2xl px-4 py-3.5"
      style={{ gap: 12, backgroundColor: colors.surface }}
    >
      <View
        className="items-center justify-center rounded-xl"
        style={{ width: 44, height: 44, backgroundColor: colors.dangerLight }}
      >
        <Ionicons name={icon} size={20} color={colors.danger} />
      </View>
      <View className="flex-1">
        <Text className="text-ink font-bold text-base" numberOfLines={1}>
          {title}
        </Text>
        <Text className="text-muted text-xs mt-0.5" numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
      {right}
    </Pressable>
  );
}

// ── screen ────────────────────────────────────────────────────────────────────

export default function SquadDetailScreen() {
  const { params } = useRoute<DetailRoute>();
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const headerHeight = useDetailHeaderHeight();
  const focused = useIsFocused();
  const userId = useAuthStore((s) => s.session?.user.id);
  const myGender = useProfileStore((s) => s.profile?.gender);
  const [codeCopied, setCodeCopied] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showAddByIdModal, setShowAddByIdModal] = useState(false);
  const [showAddManualModal, setShowAddManualModal] = useState(false);
  const [addingManually, setAddingManually] = useState(false);
  // The manual (no-account) player whose icon was tapped — opens the
  // "add their Gmail" sheet.
  const [selectedManualMember, setSelectedManualMember] = useState<{ id: string; name: string } | null>(null);
  // Challenge flow — only reachable via showChallengeCta (opened from the
  // Challenge a Team list), same hooks/modals that screen itself uses.
  const [challengeManagerModalVisible, setChallengeManagerModalVisible] = useState(false);
  const [challengeComposerVisible, setChallengeComposerVisible] = useState(false);
  const pendingChallengeAfterTeamCreate = useRef(false);
  // A join-request notification sends the host straight to Manage instead
  // of defaulting to Home — see notificationTarget.ts.
  const [teamTab, setTeamTab] = useState<SquadTeamTab>(params.initialTab === "manage" ? "manage" : "detail");
  // Opened again from a notification while this page is already in the
  // stack: switch to Manage, where the invite is listed.
  useEffect(() => {
    if (params.initialTab === "manage") setTeamTab("manage");
  }, [params.initialTab]);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [confirmingLocation, setConfirmingLocation] = useState(false);
  const [levelPickerVisible, setLevelPickerVisible] = useState(false);
  const [genderPickerVisible, setGenderPickerVisible] = useState(false);
  const [timePickerVisible, setTimePickerVisible] = useState(false);
  const [descriptionVisible, setDescriptionVisible] = useState(false);
  const updateSquad = useUpdateSquad();

  const { data: squad, isLoading, error, refetch, isRefetching } = useSquadDetail(params.squadId);
  const { data: chatUnreadCount } = useSquadChatUnreadCount(squad?.id, userId);
  // Teams and clubs can be followed, same as a player.
  const { data: followState } = useSquadFollowState(userId, squad?.id);
  const toggleFollow = useToggleSquadFollow(squad?.id, userId);
  const joinSquad = useJoinSquad();
  const leaveSquad = useLeaveSquad();
  const disbandSquad = useDisbandSquad();
  const approveMember = useApproveMember(params.squadId);
  const rejectMember = useRejectMember(params.squadId);
  const removeMember = useRemoveMember(params.squadId);
  const setMemberHost = useSetMemberHost(params.squadId);
  const setJoinBlocked = useSetSquadJoinBlocked();
  const { data: mySquadInvite } = useMyPendingSquadInvite(params.squadId, userId);
  const { isDismissed: isInviteDismissed, dismiss: dismissInvite } = useDismissedInvites();
  const createInvite = useCreateSquadInvite(params.squadId);
  const acceptInvite = useAcceptSquadInvite(params.squadId);
  const declineInvite = useDeclineSquadInvite(params.squadId);
  const { data: gameInvites, refetch: refetchGameInvites } = usePendingSquadInvites(params.squadId);
  // Invites arrive from other people (a host invites this team), so the
  // cached list can be out of date — reload it every time this page comes
  // into view (e.g. opened from a "Team invite" notification).
  useFocusEffect(
    useCallback(() => {
      refetchGameInvites();
    }, [refetchGameInvites])
  );
  const respondToGameInvite = useRespondToSquadInvite(params.squadId);
  const paymentStatuses = usePaymentStatusMap("squad", params.squadId);
  const { data: manualMembers = [] } = useSquadManualMembers(params.squadId);
  const addManualSquadMember = useAddManualSquadMember(params.squadId);
  const removeManualSquadMember = useRemoveManualSquadMember(params.squadId);
  const [openingInvite, setOpeningInvite] = useState(false);
  const { data: myManagedTeams = [], refetch: refetchMyManagedTeams } = useMyOwnedSquads(userId);
  const myManagedTeamIds = useMemo(() => myManagedTeams.map((t) => t.id).sort(), [myManagedTeams]);
  const { data: myChallenges = [] } = useTeamChallenges(myManagedTeamIds);
  // Withdraw a challenge my team already sent to this team (still waiting).
  const confirmCancelChallenge = useConfirmCancelChallengeTo(myManagedTeamIds, myChallenges);

  // Resumes "Challenge" automatically once the user comes back here having
  // just created a matching team via TeamManagerRequiredModal's "Create
  // Team" button — same pattern ChallengeTeamsScreen uses for its own list.
  useEffect(() => {
    if (!focused) return;
    void refetchMyManagedTeams();
  }, [focused, refetchMyManagedTeams]);

  useEffect(() => {
    if (!focused || !pendingChallengeAfterTeamCreate.current || !squad) return;
    if (myManagedTeams.some((team) => team.group_type === "team" && team.sport_id === squad.sport_id)) {
      pendingChallengeAfterTeamCreate.current = false;
      setChallengeComposerVisible(true);
    }
  }, [focused, myManagedTeams, squad]);

  if (isLoading) {
    return (
      <View className="flex-1 bg-app px-4 pt-4">
        <SkeletonDetailHeader />
      </View>
    );
  }

  if (error || !squad) {
    return (
      <View className="flex-1 bg-app items-center justify-center px-6">
        <Text className="text-ink font-black mb-2" style={{ fontSize: 19 }}>Not found</Text>
        <Pressable onPress={() => navigation.goBack()}>
          <Text className="text-primary font-medium">Go back</Text>
        </Pressable>
      </View>
    );
  }

  const activeMembers = squad.squad_members.filter((m) => m.status === "ACTIVE");
  // Manually added (no-account) players take a roster spot too.
  const filledCount = activeMembers.length + manualMembers.length;
  const emptySlots = squad.max_players ? Math.max(0, squad.max_players - filledCount) : 0;
  const isFull = !!squad.max_players && filledCount >= squad.max_players;
  // Owner-closed via "Block New Join Requests" — treated the same as being
  // full everywhere a player would otherwise see a way to join.
  const isClosedToJoins = isFull || squad.join_requests_blocked;

  const isOwner = squad.squad_owner_id === userId;
  const myMemberRecord = userId
    ? squad.squad_members.find((m) => m.user_id === userId && m.status === "ACTIVE")
    : null;
  // A promoted host — same authority as the owner everywhere below, enforced
  // server-side by RLS policies that accept either squad_owner_id or an
  // ACTIVE squad_members row with role='host'.
  const isHost = myMemberRecord?.role === "host";
  const canManage = isOwner || isHost;
  // Guards the notification-driven initialTab="manage" case: if whoever
  // opened this link isn't actually a host/owner, fall back to Home instead
  // of rendering nothing (Manage's own content is canManage-gated below).
  const effectiveTeamTab = teamTab === "manage" && !canManage ? "detail" : teamTab;

  const buildUpdateBase = () => ({
    squadId: squad.id,
    name: squad.name,
    skillLevel: squad.skill_level,
    location: squad.location ?? "",
    description: squad.description ?? "",
    gender: squad.gender,
  });

  const handleConfirmMapLocation = async (lat: number, lng: number) => {
    setConfirmingLocation(true);
    try {
      const label = await reverseGeocodeViaNominatim(lat, lng);
      updateSquad.mutate({ ...buildUpdateBase(), location: label });
      setLocationModalVisible(false);
    } catch (err) {
      Alert.alert("Error", getFriendlyErrorMessage(err, "Could not look up an address for this location."));
    } finally {
      setConfirmingLocation(false);
    }
  };

  const handleSaveLevel = (level: Database["public"]["Enums"]["skill_level_type"]) => {
    updateSquad.mutate({ ...buildUpdateBase(), skillLevel: level });
    setLevelPickerVisible(false);
  };

  const handleSaveGender = (gender: Database["public"]["Enums"]["game_gender_type"]) => {
    updateSquad.mutate({ ...buildUpdateBase(), gender });
    setGenderPickerVisible(false);
  };

  // Schedule only exists for a training camp — team/club squads have no
  // start_date at all, so hasEnded/timeNotSet are always false/true-but-
  // inert for them (the UI below never shows these for a non-training-camp
  // squad anyway).
  const isTrainingCamp = squad.group_type === "training_camp";
  const hasEnded = isTrainingCamp && hasSquadEnded(squad.start_date, squad.end_date, squad.end_time);
  const timeNotSet = isTrainingCamp && squad.daily_hours == null;
  const dateRange =
    squad.start_date && squad.end_date && squad.end_date !== squad.start_date
      ? `${formatDateOnly(squad.start_date)} – ${formatDateOnly(squad.end_date)}`
      : squad.start_date
        ? formatDateOnly(squad.start_date)
        : null;
  const timeLine =
    squad.start_date && squad.start_time && squad.end_time
      ? `${formatTime(squad.start_date, squad.start_time)} – ${formatTime(squad.start_date, squad.end_time)}`
      : null;

  const handleSaveTime = (startTime: string, endTime: string) => {
    // The wheel picker now collects a real End Time directly, so it's
    // always saved as-is — no more forcing a multi-day camp's end_time to
    // 23:59:59 and discarding whatever the host actually picked. Only the
    // overall end_date needs figuring out: a camp already spanning several
    // calendar days (end_date set at creation) keeps that last day; a
    // single-day one only moves to the next day if the picked Start→End
    // window itself crosses midnight. A camp created before this feature
    // existed has no start_date at all — give it today's date rather than
    // silently no-oping.
    const baseDate = squad.start_date ?? todayIso();
    const dailyHours = dailyHoursForWindow(startTime, endTime);
    const dayEnd = addMinutesWithOverflow(startTime, diffMinutes(startTime, endTime));
    const isMultiDay = !!squad.end_date && squad.end_date !== baseDate;
    const endDateValue = isMultiDay ? squad.end_date : dayEnd.daysOverflow > 0 ? addDays(baseDate, dayEnd.daysOverflow) : null;
    updateSquad.mutate(
      {
        ...buildUpdateBase(),
        startDate: baseDate,
        startTime: `${startTime}:00`,
        endTime: `${endTime}:00`,
        endDate: endDateValue,
        dailyHours,
      },
      { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not save the time.")) }
    );
    setTimePickerVisible(false);
  };
  const myPendingRecord = userId
    ? squad.squad_members.find((m) => m.user_id === userId && m.status === "PENDING")
    : null;
  const hasJoined = !!myMemberRecord;
  const hasRequested = !!myPendingRecord;
  // A Male Only/Female Only squad can't be joined by someone who doesn't
  // match — enforced server-side too (squad_members RLS), this just shows
  // why up front instead of letting them tap Request to Join and hit an error.
  const isGenderRestricted =
    squad.gender !== "mixed" && (!myGender || myGender !== squad.gender) && !hasJoined && !hasRequested;
  const pendingRequests = squad.squad_members.filter((m) => m.status === "PENDING");

  // "Request to Join" sends the request straight away — no extra sheet.
  const handleJoin = () => {
    if (!userId || joinSquad.isPending) return;
    handleSubmitJoinRequest(null, "");
  };

  const handleSubmitJoinRequest = (
    skillLevel: Database["public"]["Enums"]["skill_level_type"] | null,
    location: string
  ) => {
    if (!userId) return;
    joinSquad.mutate(
      { squadId: squad.id, userId, skillLevel, location },
      {
        onError: (err) =>
          Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send request. Try again.")),
      }
    );
  };

  const handleToggleJoinBlocked = () => {
    const nextBlocked = !squad.join_requests_blocked;
    Alert.alert(
      nextBlocked ? "Block New Join Requests?" : "Unblock New Join Requests?",
      nextBlocked
        ? `No one will be able to request to join this ${nounLower} until you unblock it.`
        : `Players will be able to request to join this ${nounLower} again.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: nextBlocked ? "Block" : "Unblock",
          style: nextBlocked ? "destructive" : "default",
          onPress: () => {
            setJoinBlocked.mutate(
              { squadId: squad.id, blocked: nextBlocked },
              {
                onError: (err) =>
                  Alert.alert("Error", getFriendlyErrorMessage(err, "Could not update this setting. Try again.")),
              }
            );
          },
        },
      ]
    );
  };

  const handleLeave = () => {
    if (!userId) return;
    Alert.alert(`Leave ${screenLabel}`, "Are you sure you want to leave?", [
      { text: "Stay", style: "cancel" },
      {
        text: "Leave",
        style: "destructive",
        onPress: () => {
          leaveSquad.mutate(
            { squadId: squad.id, userId },
            {
              onError: (err) =>
                Alert.alert("Error", getFriendlyErrorMessage(err, "Could not leave. Try again.")),
            }
          );
        },
      },
    ]);
  };

  const handleCancelRequest = () => {
    if (!userId) return;
    Alert.alert("Cancel Request", `Withdraw your request to join this ${nounLower}?`, [
      { text: "Keep Request", style: "cancel" },
      {
        text: "Withdraw",
        style: "destructive",
        onPress: () => {
          leaveSquad.mutate(
            { squadId: squad.id, userId },
            {
              onError: (err) =>
                Alert.alert("Error", getFriendlyErrorMessage(err, "Could not withdraw. Try again.")),
            }
          );
        },
      },
    ]);
  };

  // Challenge flow (showChallengeCta only) — a squad already fully matching
  // TeamChallengeComposerModal's SquadListItem shape, just missing the
  // profile/member fields this detail screen's lighter DETAIL_SELECT never
  // fetched (and the modal never reads).
  // Any team (in a sport with challenge formats) that isn't mine can be
  // challenged from its page — shown next to Join.
  const canChallenge =
    squad.group_type === "team" &&
    challengeFormatsForSport(squad.sports?.name).length > 0 &&
    !isOwner &&
    !hasJoined &&
    !myManagedTeamIds.includes(squad.id);
  const challengeOpponent: SquadListItem | null = canChallenge
    ? {
        ...squad,
        profiles: squad.profiles ? { ...squad.profiles, latitude: null, longitude: null, city: null } : null,
        squad_members: squad.squad_members.map((m) => ({
          id: m.id,
          status: m.status,
          user_id: m.user_id,
          role: m.role,
          profiles: m.profiles ? { avatar: m.profiles.avatar, full_name: m.profiles.full_name } : null,
        })),
      }
    : null;
  const challengePending = myChallenges.some(
    (c) => c.status === "pending" && myManagedTeamIds.includes(c.sender_squad_id) && c.receiver_squad_id === squad.id
  );

  const handleChallenge = () => {
    if (myManagedTeams.some((team) => team.group_type === "team" && team.sport_id === squad.sport_id)) {
      setChallengeComposerVisible(true);
    } else {
      setChallengeManagerModalVisible(true);
    }
  };

  // "Invite Team" (one team slot of a game/tournament): accepting opens the
  // same "Add Team" steps the slot's own Add Team button does, with this
  // team already picked; the invite is marked accepted once the team has
  // been added (see AddTeamScreen).
  const handleAcceptTeamSlotInvite = async (invite: GameSquadInviteWithGame) => {
    if (openingInvite) return;
    setOpeningInvite(true);
    try {
      const { gameType: _gameType, ...addTeamParams } = await fetchTeamInviteAddTeamParams(invite.id);
      void _gameType;
      // AddTeam lives in the Home stack — open it there so it works from
      // whichever tab this team page was opened in.
      (navigation as unknown as { navigate: (name: string, params: object) => void }).navigate("Home", {
        screen: "AddTeam",
        params: addTeamParams,
        initial: false,
      });
    } catch (err) {
      Alert.alert("Invite", getFriendlyErrorMessage(err, "Could not open this invite."));
    } finally {
      setOpeningInvite(false);
    }
  };

  const handleRespondGameInvite = (inviteId: string, accept: boolean) => {
    respondToGameInvite.mutate(
      { inviteId, accept },
      {
        onError: (err) =>
          Alert.alert("Error", getFriendlyErrorMessage(err, "Could not respond to invite.")),
      }
    );
  };

  const handleApprove = (squadMemberId: string, name: string | null) => {
    approveMember.mutate(squadMemberId, {
      onError: (err) =>
        Alert.alert("Error", getFriendlyErrorMessage(err, `Could not approve ${name ?? "member"}.`)),
    });
  };

  const handleReject = (squadMemberId: string, name: string | null) => {
    Alert.alert(
      "Reject Request",
      `Reject ${name ?? "this player"}'s request to join?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reject",
          style: "destructive",
          onPress: () => {
            rejectMember.mutate(squadMemberId, {
              onError: (err) =>
                Alert.alert("Error", getFriendlyErrorMessage(err, "Could not reject request.")),
            });
          },
        },
      ]
    );
  };

  const handleRemove = (squadMemberId: string, name: string | null) => {
    Alert.alert(
      "Remove Member",
      `Remove ${name ?? "this member"} from the ${nounLower}? They won't be able to rejoin without sending a new request.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            removeMember.mutate(squadMemberId, {
              onError: (err) =>
                Alert.alert("Error", getFriendlyErrorMessage(err, "Could not remove member.")),
            });
          },
        },
      ]
    );
  };

  const handleManageMember = (squadMemberId: string, name: string | null, currentlyHost: boolean) => {
    const label = name ?? "this member";
    Alert.alert(
      currentlyHost ? "Remove as Host?" : `Make ${screenLabel} Host?`,
      currentlyHost
        ? `${label} will lose host privileges and go back to being a regular member.`
        : `${label} will be able to manage members, edit the ${nounLower}, and everything else a host can do.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: currentlyHost ? "Remove Host" : "Make Host",
          style: currentlyHost ? "destructive" : "default",
          onPress: () => {
            setMemberHost.mutate(
              { squadMemberId, isHost: !currentlyHost },
              {
                onError: (err) =>
                  Alert.alert("Error", getFriendlyErrorMessage(err, "Could not update host status.")),
              }
            );
          },
        },
      ]
    );
  };

  // The three-dot button on a member's avatar — picks between the two
  // existing actions below, each of which still shows its own confirmation.
  const handleOpenMemberMenu = (squadMemberId: string, name: string | null, currentlyHost: boolean) => {
    Alert.alert(name ?? "Member", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: currentlyHost ? "Remove as Host" : "Make Squad Host", onPress: () => handleManageMember(squadMemberId, name, currentlyHost) },
      { text: "Remove Member", style: "destructive", onPress: () => handleRemove(squadMemberId, name) },
    ]);
  };

  const handleDisband = () => {
    // Same wording as the "Delete This …" row that opens it.
    Alert.alert(`Delete ${screenLabel}`, `This will permanently delete the ${nounLower} for everyone. This cannot be undone.`, [
      { text: "Keep", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          // A team's confirmed challenge fixtures go with it — otherwise
          // their auto-created match game stays live with nobody to cancel it.
          if (squad.group_type === "team") {
            try {
              await cancelScheduledFixturesForSquad(squad.id);
            } catch (err) {
              Alert.alert("Error", getFriendlyErrorMessage(err, "Could not cancel this team's fixtures, so it wasn't deleted."));
              return;
            }
          }
          disbandSquad.mutate(squad.id, {
            onSuccess: () => navigation.goBack(),
            onError: (err) =>
              Alert.alert("Error", getFriendlyErrorMessage(err, "Could not delete.")),
          });
        },
      },
    ]);
  };

  const handleCopySquadCode = async () => {
    await Clipboard.setStringAsync(squad.squad_code);
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 1500);
  };

  const handleAcceptInvite = () => {
    if (!mySquadInvite) return;
    acceptInvite.mutate(mySquadInvite.id, {
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not accept invite.")),
    });
  };

  const handleDeclineInvite = () => {
    if (!mySquadInvite) return;
    Alert.alert("Decline Invite", `Decline the invite to "${squad.name}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Decline",
        style: "destructive",
        onPress: () =>
          declineInvite.mutate(mySquadInvite.id, {
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not decline invite.")),
          }),
      },
    ]);
  };

  const isBusy = joinSquad.isPending || leaveSquad.isPending || disbandSquad.isPending;
  const isApprovingOrRejecting = approveMember.isPending || rejectMember.isPending || removeMember.isPending;

  // The simplified Create Squad form never collects skill level/gender —
  // both stay at their silent defaults (null / "mixed") until a host
  // deliberately sets them here, same "Select Level"/"Select Gender"
  // pattern Create Tournament's own Hub uses.
  const squadSkillLabel = squad.skill_level ? skillLabel(squad.skill_level) : canManage ? "Select Level" : "Any Level";
  const squadSkillColor = squad.skill_level ? SQUAD_SKILL_COLORS[squad.skill_level] : canManage ? colors.primary : colors.muted;
  const genderLabel = squad.gender === "male" ? "Male Only" : squad.gender === "female" ? "Female Only" : canManage ? "Select Gender" : "Everyone";
  const genderPillColor = squad.gender === "male" ? GENDER_COLORS.male : squad.gender === "female" ? GENDER_COLORS.female : canManage ? colors.primary : colors.muted;

  const sportIconInfo = squad.sports?.name ? getSportIcon(squad.sports.name) : null;

  // A team-type group gains the tab suite below — every other group_type
  // ('group'/'club'/'training_camp') renders exactly as it always has, no
  // tab bar at all.
  const isTeamGroup = squad.group_type === "team";
  const teamSportKind = isTeamGroup ? classifySportKind(squad.sports?.name) : null;
  const screenLabel =
    squad.group_type === "team" ? "Team" : squad.group_type === "club" ? "Club" : squad.group_type === "training_camp" ? "Training Camp" : "Squad";
  const nounLower = screenLabel.toLowerCase();
  // Followers exist for teams and clubs (not groups / training camps).
  const isFollowable = squad.group_type === "team" || squad.group_type === "club";

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Brandbook hero: court illustration + sport cut-out, glass buttons,
          status chips, condensed name, location and the tabs. */}
      <View style={{ borderBottomLeftRadius: 26, borderBottomRightRadius: 26, overflow: "hidden", backgroundColor: "#0B0B14", zIndex: 5, minHeight: headerHeight, justifyContent: "space-between" }}>
        {squad.cover_url ? <CoverImageBackdrop uri={squad.cover_url} /> : <BrandCourtArt sport={squad.sports?.name} />}
        <LinearGradient
          colors={["rgba(11,11,20,0.3)", "rgba(11,11,20,0.45)", "rgba(11,11,20,0.94)"]}
          locations={[0, 0.4, 1]}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        />
        <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 16 }}>
          <View className="flex-row items-center" style={{ gap: 8, minHeight: 44 }}>
            <BrandIconButton onPress={() => navigation.goBack()} style={{ backgroundColor: "rgba(11,11,20,0.55)" }} />
            <View className="flex-1">
              <Text numberOfLines={1} style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 21, lineHeight: 23, color: "#FFFFFF", textTransform: "uppercase", paddingTop: 2 }}>
                {squad.name}
              </Text>
              <View className="flex-row items-center" style={{ gap: 5, marginTop: 1 }}>
                {(() => {
                  const c = hasEnded ? { label: "Ended", bg: "#5E5E73" } : isClosedToJoins ? { label: "Full", bg: "#B45309" } : { label: "Open", bg: "#15803D" };
                  return (
                    <View style={{ height: 16, paddingHorizontal: 5, borderRadius: 5, backgroundColor: c.bg, justifyContent: "center" }}>
                      <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 11, letterSpacing: 0.8, textTransform: "uppercase", color: "#FFFFFF" }}>{c.label}</Text>
                    </View>
                  );
                })()}
                <Text numberOfLines={1} style={{ fontSize: 11, color: "rgba(255,255,255,0.75)", flexShrink: 1 }}>
                  {[screenLabel, squad.sports?.name ?? squad.custom_sport_name, squad.training_camp_type].filter(Boolean).join(" · ")}
                </Text>
              </View>
              {(squad.location || canManage) && (
                <Pressable disabled={!canManage} onPress={() => setLocationModalVisible(true)} className="flex-row items-center self-start" style={{ gap: 3, marginTop: 1 }}>
                  <Ionicons name="location-outline" size={11} color="rgba(255,255,255,0.7)" />
                  <Text style={{ fontSize: 11, color: squad.location ? "rgba(255,255,255,0.7)" : "#FF7A45" }} numberOfLines={1}>
                    {squad.location || "Set Location"}
                  </Text>
                </Pressable>
              )}
            </View>
            <ShareButton
              iconOnly
              onPress={() => shareWithLink(buildSquadShareUrl(squad.id), `${squad.name}${squad.squad_code ? ` · ID: ${squad.squad_code}` : ""}`)}
            />
            {isFollowable && !isOwner && !!userId && (
              <Pressable
                onPress={() =>
                  toggleFollow.mutate(!followState?.isFollowing, {
                    onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not update follow.")),
                  })
                }
                disabled={toggleFollow.isPending}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={followState?.isFollowing ? `Unfollow ${nounLower}` : `Follow ${nounLower}`}
              >
                {followState?.isFollowing ? (
                  <View
                    className="flex-row items-center justify-center"
                    style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: "rgba(11,11,20,0.55)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" }}
                  >
                    {toggleFollow.isPending ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Ionicons name="heart" size={17} color="#FF5A5F" />
                    )}
                  </View>
                ) : (
                  <View
                    className="items-center justify-center"
                    style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: "rgba(11,11,20,0.55)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" }}
                  >
                    {toggleFollow.isPending ? (
                      <ActivityIndicator size="small" color="white" />
                    ) : (
                      <Ionicons name="heart-outline" size={17} color="#FFFFFF" />
                    )}
                  </View>
                )}
              </Pressable>
            )}
            {(isOwner || hasJoined) && (
              <Pressable
                onPress={() => navigation.navigate("SquadChat", { squadId: squad.id, squadName: squad.name })}
                hitSlop={8}
                accessibilityLabel="Open chat"
                className="items-center justify-center"
                style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: "rgba(11,11,20,0.55)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" }}
              >
                <ChatIcon size={20} unreadCount={chatUnreadCount} />
              </Pressable>
            )}
          </View>
          <SquadTeamTabBar
            dark
            value={teamTab}
            onChange={setTeamTab}
            showStatistics={teamSportKind === "cricket"}
            showManage={canManage}
            fullTeamTabs={isTeamGroup}
          />
        </View>
      </View>

      {effectiveTeamTab === "detail" && (
      <>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: hasJoined ? 40 : 120 }}
        refreshControl={<PullToRefresh refreshing={isRefetching} onRefresh={refetch} />}
      >

        {mySquadInvite && !isInviteDismissed(mySquadInvite.id) && (
          <View className="mx-5 mt-5 bg-blue-50 border border-blue-200 rounded-2xl p-4">
            <View className="flex-row items-start">
              <Text className="text-ink font-semibold text-sm mb-1 flex-1 pr-2">
                {mySquadInvite.profiles?.full_name ?? "The owner"} invited you to this squad
              </Text>
              <Pressable onPress={() => dismissInvite(mySquadInvite.id)} hitSlop={8} className="-mt-1 -mr-1 p-1">
                <Ionicons name="close" size={18} color={colors.muted} />
              </Pressable>
            </View>
            <Text className="text-muted text-xs mb-3">Accept to join instantly — no approval needed.</Text>
            <View className="flex-row" style={{ gap: 8 }}>
              <Pressable
                onPress={handleDeclineInvite}
                disabled={declineInvite.isPending || acceptInvite.isPending}
                className="flex-1 border border-danger rounded-lg py-2.5 items-center"
              >
                <Text className="text-danger font-semibold text-sm">Decline</Text>
              </Pressable>
              <Pressable
                onPress={handleAcceptInvite}
                disabled={declineInvite.isPending || acceptInvite.isPending}
                className="flex-1"
              >
                <GradientFill className="rounded-lg py-2.5 items-center">
                  {acceptInvite.isPending ? (
                    <ActivityIndicator size="small" color="white" />
                  ) : (
                    <Text className="text-jazba-white font-semibold text-sm">Accept</Text>
                  )}
                </GradientFill>
              </Pressable>
            </View>
          </View>
        )}

        {/* Brandbook: stat card, then the info rows card. */}
        <View className="px-3.5" style={{ paddingTop: 20 }}>
          {/* Training camps run on dates — Live / Upcoming / Completed. */}
          {(() => {
            const lc = isTrainingCamp ? scheduleLifecycle(squad.start_date, squad.start_time, squad.end_date, squad.end_time) : null;
            return lc ? (
              <View className="flex-row" style={{ marginBottom: 10 }}>
                <LifecycleStatusPill status={lc} />
              </View>
            ) : null;
          })()}
          <View className="flex-row" style={{ gap: 10 }}>
            <View className="bg-surface border border-border flex-1" style={{ ...cardShadow, borderRadius: 18, padding: 12 }}>
              <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 28 }}>
                {filledCount}
                {squad.max_players ? <Text className="text-muted" style={{ fontFamily: undefined, fontSize: 11 }}>/{squad.max_players}</Text> : null}
              </Text>
              <Text className="text-muted font-bold" style={{ fontSize: 10, letterSpacing: 1.2, textTransform: "uppercase", marginTop: 4 }}>Members</Text>
            </View>
            {!!squad.max_players && (
              <View className="bg-surface border border-border flex-1" style={{ ...cardShadow, borderRadius: 18, padding: 12 }}>
                <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 28, color: emptySlots > 0 ? colors.primaryDark : colors.muted }}>{emptySlots}</Text>
                <Text className="text-muted font-bold" style={{ fontSize: 10, letterSpacing: 1.2, textTransform: "uppercase", marginTop: 4 }}>Spots Left</Text>
              </View>
            )}
            {isFollowable && (
              <View className="bg-surface border border-border flex-1" style={{ ...cardShadow, borderRadius: 18, padding: 12 }}>
                <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 28 }}>{followState?.followerCount ?? 0}</Text>
                <Text className="text-muted font-bold" style={{ fontSize: 10, letterSpacing: 1.2, textTransform: "uppercase", marginTop: 4 }}>
                  {(followState?.followerCount ?? 0) === 1 ? "Follower" : "Followers"}
                </Text>
              </View>
            )}
          </View>

          {/* Team rating — same formula as a player's rating. */}
          {isTeamGroup && <SquadTeamRatingCard squad={squad} />}

          {(isOwner || hasJoined) && !hasEnded && (
            <BrandButton label="Invite" kind="out" icon="person-add-outline" onPress={() => setShowInviteModal(true)} style={{ marginTop: 12 }} />
          )}

          <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, marginTop: 12, overflow: "hidden" }}>
            <Pressable
              disabled={!canManage}
              onPress={() => setLevelPickerVisible(true)}
              className="flex-row items-center"
              style={{ gap: 12, paddingHorizontal: 14, paddingVertical: 12 }}
            >
              <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primaryLight }}>
                <Ionicons name="flash" size={17} color={colors.primaryDark} />
              </View>
              <View className="flex-1">
                <Text className="text-ink font-bold" style={{ fontSize: 13.5 }}>Skill Level · Open To</Text>
                <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }}>{squadSkillLabel} · {genderLabel}</Text>
              </View>
              {canManage ? (
                <Pressable onPress={() => setGenderPickerVisible(true)} hitSlop={8}>
                  <BrandPill label="Open To" kind="soft" />
                </Pressable>
              ) : null}
            </Pressable>
            {isTrainingCamp && (!timeNotSet || canManage) && (
              <Pressable
                disabled={!canManage}
                onPress={() => setTimePickerVisible(true)}
                className="flex-row items-center"
                style={{ gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border }}
              >
                <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primaryLight }}>
                  <Ionicons name="calendar-outline" size={17} color={colors.primaryDark} />
                </View>
                <View className="flex-1">
                  <Text className="text-ink font-bold" style={{ fontSize: 13.5 }}>Training time</Text>
                  <Text style={{ fontSize: 11.5, marginTop: 1, color: timeNotSet ? colors.primaryDark : colors.muted }}>{timeNotSet ? "Select Time" : timeLine}</Text>
                </View>
              </Pressable>
            )}
            {(isOwner || hasJoined) && (
              <View className="flex-row items-center" style={{ gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border }}>
                <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primaryLight }}>
                  <Ionicons name="copy-outline" size={17} color={colors.primaryDark} />
                </View>
                <View className="flex-1">
                  <Text className="text-ink font-bold" style={{ fontSize: 13.5 }}>{screenLabel} ID</Text>
                  <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }}>{squad.squad_code}</Text>
                </View>
                <Pressable onPress={handleCopySquadCode} hitSlop={8}>
                  <BrandPill label={codeCopied ? "Copied" : "Copy"} kind="soft" />
                </Pressable>
              </View>
            )}
          </View>
          {!!dateRange && (
            <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 8 }}>{dateRange}</Text>
          )}
        </View>

        {/* Description */}
        {/* Payment details + receipts (only when the host added payment details). */}
        {squad.group_type !== "team" && (
          <PaymentSection
            entityType="squad"
            entityId={squad.id}
            viewerKey={`${hasJoined}-${hasRequested}`}
            allowMonthlyRefresh={squad.group_type === "training_camp" || squad.group_type === "club"}
          />
        )}

        {(!!squad.description || canManage) && (
          <View className="px-3.5 mt-6">
            <Pressable
              disabled={!canManage}
              onPress={() => setDescriptionVisible(true)}
              className="bg-surface border border-border"
              style={{ ...cardShadow, borderRadius: 18, padding: 14 }}
            >
              <View className="flex-row items-center" style={{ gap: 8 }}>
                <Text className="text-ink font-black flex-1" style={{ fontSize: 17 }}>About this {nounLower}</Text>
                {canManage && !!squad.description ? <Ionicons name="create-outline" size={17} color={colors.primaryDark} /> : null}
              </View>
              {squad.description ? (
                <Text className="text-ink mt-1.5" style={{ fontSize: 13, lineHeight: 19 }}>{squad.description}</Text>
              ) : (
                <Text className="font-bold mt-1.5" style={{ fontSize: 13, color: colors.primaryDark }}>Add Description</Text>
              )}
            </Pressable>
          </View>
        )}

        {/* Members — brandbook list rows. */}
        <View className="px-3.5 mt-6">
          <View className="flex-row items-center mb-3" style={{ gap: 7 }}>
            <Ionicons name="people" size={17} color={colors.primaryDark} />
            <Text className="text-ink font-black flex-1" style={{ fontSize: 18.5 }}>
              Members · {filledCount}{squad.max_players ? `/${squad.max_players}` : ""}
            </Text>
            {!!squad.max_players && (emptySlots > 0 ? <BrandPill label={`${emptySlots} spot${emptySlots !== 1 ? "s" : ""} left`} kind="soft" /> : <BrandPill label="Full" kind="mute" />)}
          </View>
          <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, overflow: "hidden" }}>
            {activeMembers.map((m, i) => {
              const nm = m.profiles?.full_name ?? "Member";
              const ini = nm.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";
              const isCap = m.user_id === squad.squad_owner_id;
              const isHostRole = m.role === "host";
              return (
                <Pressable
                  key={m.id}
                  onPress={() => navigation.navigate("PlayerProfile", { userId: m.user_id })}
                  className="flex-row items-center"
                  style={{ gap: 11, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}
                >
                  <View>
                  <PlayerRatingWrap userId={m.user_id} size={38}>
                  {m.profiles?.avatar ? (
                    <Image source={{ uri: m.profiles.avatar }} style={{ width: 38, height: 38, borderRadius: 19 }} />
                  ) : (
                    <View className="items-center justify-center" style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: ["#2F5BFF", "#C2370A", "#15803D", "#6D28D9", "#B45309", "#0369A1", "#BE185D"][nm.length % 7] }}>
                      <Text style={{ color: "#FFFFFF", fontSize: 12 }} className="font-extrabold">{ini}</Text>
                    </View>
                  )}
                  </PlayerRatingWrap>
                  <PaymentStar status={paymentStatuses.get(m.user_id)} size={11} />
                  </View>
                  <View className="flex-1">
                    <Text className="text-ink font-bold" style={{ fontSize: 13.5 }} numberOfLines={1}>{nm}</Text>
                    <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }} numberOfLines={1}>{isCap ? "Captain" : isHostRole ? "Host" : "Member"}</Text>
                  </View>
                  {isCap ? <BrandPill label="Captain" kind="soft" /> : isHostRole ? <BrandPill label="Host" kind="line" /> : null}
                </Pressable>
              );
            })}
            {manualMembers.map((m, i) => {
              const nm = m.manual_name;
              const ini = nm.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";
              return (
                <Pressable
                  key={m.id}
                  disabled={!canManage}
                  onPress={() => setSelectedManualMember({ id: m.id, name: nm })}
                  className="flex-row items-center"
                  style={{ gap: 11, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: activeMembers.length === 0 && i === 0 ? 0 : 1, borderTopColor: colors.border }}
                >
                  <View className="items-center justify-center" style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: ["#2F5BFF", "#C2370A", "#15803D", "#6D28D9", "#B45309", "#0369A1", "#BE185D"][nm.length % 7] }}>
                    <Text style={{ color: "#FFFFFF", fontSize: 12 }} className="font-extrabold">{ini}</Text>
                  </View>
                  <View className="flex-1">
                    <Text className="text-ink font-bold" style={{ fontSize: 13.5 }} numberOfLines={1}>{nm}</Text>
                    <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }} numberOfLines={1}>Added manually</Text>
                  </View>
                  {canManage && <Ionicons name="mail-outline" size={17} color={colors.muted} />}
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Leave Group — the original owner can't leave (no "leave" concept
            for them, disbanding in Manage is the only way out); a promoted
            host is still a regular member underneath, so they get this too. */}
        {hasJoined && !isOwner && (
          <View className="px-3.5 mt-6">
            {leaveSquad.isPending ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <BrandButton label={`Leave ${screenLabel}`} kind="dan" onPress={handleLeave} />
            )}
          </View>
        )}
      </ScrollView>

      {/* CTA — only for people who aren't members yet (Delete/Leave moved
          inline above, under "Captained by"). */}
      {!hasJoined && (
      <View className="absolute bottom-0 left-0 right-0 bg-app px-3.5 pt-3 pb-3">
        {canChallenge ? (
          // Join (shorter) with Challenge to its right.
          <View className="flex-row" style={{ gap: 8 }}>
            <View style={{ flex: 1, gap: 8 }}>
              {isBusy ? (
                <View style={{ height: 48, justifyContent: "center" }}><ActivityIndicator color={colors.primary} /></View>
              ) : hasRequested ? (
                <>
                  <BrandButton label="Requested" kind="soft" icon="time-outline" disabled />
                  <BrandButton label="Cancel Request" kind="dan" onPress={handleCancelRequest} />
                </>
              ) : isClosedToJoins ? (
                <BrandButton label="Full" kind="mute" disabled />
              ) : isGenderRestricted ? (
                <BrandButton label={squad.gender === "male" ? "Male Only" : "Female Only"} kind="mute" disabled />
              ) : (
                <BrandButton label="Join" icon="person-add-outline" kind="out" onPress={handleJoin} />
              )}
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              {challengePending ? (
                <>
                  <BrandButton label="Pending" kind="mute" icon="time-outline" disabled />
                  <BrandButton label="Cancel Challenge" kind="dan" onPress={() => confirmCancelChallenge(squad.id, squad.name)} />
                </>
              ) : (
                <BrandButton label="Challenge" icon="flash" onPress={handleChallenge} />
              )}
            </View>
          </View>
        ) : isBusy ? (
          <ActivityIndicator color={colors.primary} />
        ) : hasRequested ? (
          <View style={{ gap: 8 }}>
            <BrandButton label="Request Sent — Awaiting Captain Approval" kind="soft" disabled />
            <BrandButton label="Cancel Request" kind="dan" onPress={handleCancelRequest} />
          </View>
        ) : hasEnded ? (
          <BrandButton label={`This ${screenLabel} Has Ended`} kind="mute" disabled />
        ) : isClosedToJoins ? (
          <BrandButton label={`${screenLabel} is Full`} kind="mute" disabled />
        ) : isGenderRestricted ? (
          <View className="rounded-xl py-4 items-center px-6" style={{ backgroundColor: colors.surfaceRaised }}>
            <Text className="text-muted font-semibold text-center">
              This {nounLower} is open to {squad.gender === "male" ? "male" : "female"} players only, so you can't
              request to join.
            </Text>
          </View>
        ) : (
          <BrandButton label="Request to Join" kind="pri" onPress={handleJoin} />
        )}
      </View>
      )}
      </>
      )}

      {/* MANAGE — host/co-host only, same section split Event's own
          EventManageTab uses: block toggle, invites, join requests, member
          management, delete. */}
      {effectiveTeamTab === "manage" && canManage && (
        <ScrollView className="flex-1" contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 16 }}>
          <ManageActionRow
            icon="person-remove-outline"
            title="Block New Join Requests"
            subtitle={`Prevent new users from requesting to join`}
            disabled={setJoinBlocked.isPending}
            right={
              setJoinBlocked.isPending ? (
                <ActivityIndicator size="small" color={colors.danger} />
              ) : (
                <Switch
                  value={squad.join_requests_blocked}
                  onValueChange={handleToggleJoinBlocked}
                  disabled={setJoinBlocked.isPending}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor="white"
                />
              )
            }
          />

          {disbandSquad.isPending ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <ManageActionRow
              icon="trash-outline"
              title={`Delete This ${screenLabel}`}
              subtitle={`Permanently delete this ${nounLower}`}
              onPress={handleDisband}
              right={<Ionicons name="chevron-forward" size={18} color={colors.muted} />}
            />
          )}

          {(gameInvites?.length ?? 0) > 0 && (
            <View>
              <Text className="text-ink font-semibold text-sm mb-1">Game Invites ({gameInvites!.length})</Text>
              <Text className="text-muted text-xs mb-2">A host invited your {nounLower} to join their game or tournament.</Text>
              {gameInvites!.map((invite) => (
                <View key={invite.id} className="flex-row items-center border border-border rounded-xl px-3 py-2.5 mb-2" style={{ gap: 10 }}>
                  <View className="flex-1">
                    <Text className="text-ink text-sm font-medium" numberOfLines={1}>{invite.games?.title ?? "Game"}</Text>
                    <Text className="text-muted text-xs mt-0.5">
                      {invite.games?.game_type === "TOURNAMENT" ? "Tournament" : "Game"}
                      {invite.team_id && invite.games?.players_per_team ? ` · ${invite.games.players_per_team} players needed` : ""}
                    </Text>
                  </View>
                  <Pressable onPress={() => handleRespondGameInvite(invite.id, false)} disabled={respondToGameInvite.isPending || openingInvite} className="rounded-lg px-3 py-2 bg-gray-100">
                    <Text className="text-muted text-xs font-semibold">Decline</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => (invite.team_id ? handleAcceptTeamSlotInvite(invite) : handleRespondGameInvite(invite.id, true))}
                    disabled={respondToGameInvite.isPending || openingInvite}
                    style={primaryButtonShadow}
                  >
                    <GradientFill className="rounded-lg px-3 py-2">
                      <Text className="text-jazba-white text-xs font-semibold">Accept</Text>
                    </GradientFill>
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          {pendingRequests.length > 0 && (
            <View>
              <Text className="text-ink font-semibold text-sm mb-1">Join Requests ({pendingRequests.length})</Text>
              <Text className="text-muted text-xs mb-2">Approve members before they're added to the {nounLower}.</Text>
              {pendingRequests.map((m) => (
                <SquadPendingRequestRow
                  key={m.id}
                  name={m.profiles?.full_name ?? null}
                  avatar={m.profiles?.avatar ?? null}
                  userId={m.user_id}
                  location={m.location ?? m.profiles?.city ?? null}
                  disabled={isApprovingOrRejecting || isFull}
                  onApprove={() => handleApprove(m.id, m.profiles?.full_name ?? null)}
                  onReject={() => handleReject(m.id, m.profiles?.full_name ?? null)}
                  onPressAvatar={() => navigation.navigate("PlayerProfile", { userId: m.user_id })}
                />
              ))}
              {isFull && (
                <Text className="text-orange-600 text-xs mt-2">
                  {screenLabel} is full — reject remaining requests or remove a member to approve more.
                </Text>
              )}
            </View>
          )}

          <View>
            <View className="mb-3" style={{ gap: 10 }}>
              <Text className="text-ink font-semibold text-sm">Manage Members</Text>
              {!hasEnded && (
                <View className="flex-row items-center flex-wrap" style={{ gap: 8 }}>
                  <Pressable
                    onPress={() => {
                      if (isFull) {
                        Alert.alert(`${screenLabel} Full`, `This ${nounLower} is full.`);
                        return;
                      }
                      setShowAddManualModal(true);
                    }}
                    className="flex-row items-center rounded-full border border-primary"
                    style={{ paddingHorizontal: 12, paddingVertical: 9, gap: 5 }}
                  >
                    <Ionicons name="person-add-outline" size={14} color={colors.primary} />
                    <Text className="text-primary text-xs font-bold">Add Player Manually</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setShowAddByIdModal(true)}
                    className="flex-row items-center rounded-full border border-primary"
                    style={{ paddingHorizontal: 12, paddingVertical: 9, gap: 5 }}
                  >
                    <Ionicons name="key-outline" size={14} color={colors.primary} />
                    <Text className="text-primary text-xs font-bold">Add by ID</Text>
                  </Pressable>
                </View>
              )}
            </View>
            <View className="flex-row flex-wrap" style={{ gap: 12 }}>
              {activeMembers.map((m) => {
                const rowIsOwner = m.user_id === squad.squad_owner_id;
                return (
                  <MemberAvatar
                    key={m.id}
                    userId={m.user_id}
                    name={m.profiles?.full_name ?? null}
                    avatar={m.profiles?.avatar ?? null}
                    isOwner={rowIsOwner}
                    isHost={m.role === "host"}
                    paymentStatus={paymentStatuses.get(m.user_id)}
                    onOpenMenu={!rowIsOwner && !isApprovingOrRejecting ? () => handleOpenMemberMenu(m.id, m.profiles?.full_name ?? null, m.role === "host") : undefined}
                    onPressAvatar={() => navigation.navigate("PlayerProfile", { userId: m.user_id })}
                  />
                );
              })}
              {/* Manually added players — tap the icon to add their Gmail
                  (or remove them). */}
              {manualMembers.map((m) => (
                <MemberAvatar
                  key={m.id}
                  name={m.manual_name}
                  avatar={null}
                  isOwner={false}
                  onPressAvatar={() => setSelectedManualMember({ id: m.id, name: m.manual_name })}
                />
              ))}
            </View>
          </View>
        </ScrollView>
      )}

      {isTeamGroup && effectiveTeamTab !== "detail" && effectiveTeamTab !== "manage" && (
        <ScrollView className="flex-1" contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
          {teamTab === "overview" && <SquadTeamOverview squad={squad} />}
          {teamTab === "players" && <SquadTeamPlayers squad={squad} isCricket={teamSportKind === "cricket"} />}
          {teamTab === "matches" && <SquadTeamMatches squad={squad} />}
          {teamTab === "tournaments" && <SquadTeamTournaments squad={squad} />}
          {teamTab === "statistics" && teamSportKind === "cricket" && <SquadTeamStatistics squad={squad} />}
          {teamTab === "compare" && <SquadTeamCompare squad={squad} />}
        </ScrollView>
      )}


      <InviteUsersModal
        visible={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        title={`Invite Players · ${squad.name}`}
        sentInvite={{ kind: "squad", targetId: squad.id }}
        excludeIds={[squad.squad_owner_id, ...squad.squad_members.filter((m) => m.status === "ACTIVE" || m.status === "PENDING").map((m) => m.user_id)]}
        onInvite={async (user) => {
          if (!userId) return;
          await createInvite.mutateAsync({ invitedUserId: user.id, invitedBy: userId });
        }}
      />

      <AddMemberByIdModal
        visible={showAddByIdModal}
        onClose={() => setShowAddByIdModal(false)}
        squadId={squad.id}
        excludeUserIds={[squad.squad_owner_id, ...squad.squad_members.map((m) => m.user_id)]}
        disabledReason={isFull ? `This ${nounLower} is full.` : undefined}
        groupNoun={nounLower}
      />

      <AddManualMemberModal
        visible={showAddManualModal}
        onClose={() => setShowAddManualModal(false)}
        submitting={addingManually}
        maxPlayers={squad.max_players ? emptySlots : null}
        nameOptionSubtitle="Just type the player's name — they're added to the team right away. You can add their Gmail later (tap their icon) to keep their stats."
        onSubmit={async (players) => {
          setAddingManually(true);
          let addedCount = 0;
          try {
            for (const { name, email } of players) {
              await addManualSquadMember.mutateAsync({ name, email });
              addedCount++;
            }
            setShowAddManualModal(false);
          } catch (err) {
            if (addedCount > 0) {
              Alert.alert(
                "Some Players Weren't Added",
                `Added ${addedCount} of ${players.length} player(s). ${getFriendlyErrorMessage(err, "Could not add the rest.")}`
              );
              setShowAddManualModal(false);
            } else {
              Alert.alert("Error", getFriendlyErrorMessage(err, "Could not add the player(s)."));
            }
          } finally {
            setAddingManually(false);
          }
        }}
      />

      <ManualPlayerEmailModal
        visible={!!selectedManualMember}
        onClose={() => setSelectedManualMember(null)}
        kind="squad_manual"
        memberId={selectedManualMember?.id ?? null}
        name={selectedManualMember?.name ?? ""}
        removing={removeManualSquadMember.isPending}
        onRemove={() => {
          const target = selectedManualMember;
          if (!target) return;
          Alert.alert("Remove Player", `Remove ${target.name} from this ${nounLower}?`, [
            { text: "Cancel", style: "cancel" },
            {
              text: "Remove",
              style: "destructive",
              onPress: () =>
                removeManualSquadMember.mutate(target.id, {
                  onSuccess: () => setSelectedManualMember(null),
                  onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not remove the player.")),
                }),
            },
          ]);
        }}
      />

      <TeamManagerRequiredModal
        visible={challengeManagerModalVisible}
        onClose={() => setChallengeManagerModalVisible(false)}
        onCreateTeam={() => {
          pendingChallengeAfterTeamCreate.current = true;
          setChallengeManagerModalVisible(false);
          navigation.navigate("CreateSquad", { presetType: "team", lockType: true, presetSportId: squad.sport_id ?? undefined, lockSport: true });
        }}
      />


      <TeamChallengeComposerModal
        visible={challengeComposerVisible}
        senderTeams={myManagedTeams.filter((team) => team.group_type === "team")}
        opponent={challengeOpponent}
        onClose={() => setChallengeComposerVisible(false)}
        onSent={() => {
          setChallengeComposerVisible(false);
          // "TeamChallenges" only exists in the Home stack — open it when
          // this page sits there, otherwise just confirm the challenge.
          if (navigation.getState()?.routeNames?.includes("TeamChallenges" as never)) {
            (navigation.navigate as (screen: string, params?: unknown) => void)("TeamChallenges", undefined);
          } else {
            Alert.alert("Challenge sent", "The other team’s managers have been notified.");
          }
        }}
      />

      <Modal visible={locationModalVisible} animationType="fade" transparent onRequestClose={() => setLocationModalVisible(false)}>
        <View className="flex-1 items-center justify-center px-5" style={{ backgroundColor: "rgba(0,0,0,0.45)" }}>
          <View className="w-full rounded-3xl p-5" style={{ backgroundColor: colors.surface, maxWidth: 420 }}>
            <View className="flex-row items-center justify-between mb-3">
              <Text className="font-extrabold" style={{ color: colors.ink, fontSize: 18 }}>Set Location</Text>
              <Pressable onPress={() => setLocationModalVisible(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.ink} />
              </Pressable>
            </View>
            <LocationMapPicker onConfirm={handleConfirmMapLocation} confirming={confirmingLocation} selectedLabel={squad.location} />
          </View>
        </View>
      </Modal>

      <Modal visible={levelPickerVisible} animationType="fade" transparent onRequestClose={() => setLevelPickerVisible(false)}>
        <View className="flex-1 items-center justify-center px-6" style={{ backgroundColor: "rgba(0,0,0,0.45)" }}>
          <View className="w-full rounded-3xl p-5" style={{ backgroundColor: colors.surface, maxWidth: 380 }}>
            <Text className="font-extrabold mb-3" style={{ color: colors.ink, fontSize: 18 }}>Select Level</Text>
            <PillRow
              options={[
                { label: "Beginner", value: "beginner" },
                { label: "Intermediate", value: "intermediate" },
                { label: "Expert", value: "expert" },
              ]}
              value={squad.skill_level}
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
          <View className="w-full rounded-3xl p-5" style={{ backgroundColor: colors.surface, maxWidth: 380 }}>
            <Text className="font-extrabold mb-3" style={{ color: colors.ink, fontSize: 18 }}>Select Gender</Text>
            <PillRow
              options={[
                { label: "Everyone", value: "mixed" },
                { label: "Male Only", value: "male" },
                { label: "Female Only", value: "female" },
              ]}
              value={squad.gender}
              onChange={handleSaveGender}
            />
            <Pressable onPress={() => setGenderPickerVisible(false)} hitSlop={8} className="self-end mt-4">
              <Text className="font-bold text-sm" style={{ color: colors.muted }}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <SelectTimeRangeModal
        visible={timePickerVisible}
        onClose={() => setTimePickerVisible(false)}
        initialStartTime={squad.start_time ?? "09:00"}
        initialEndTime={squad.end_time ?? "11:00"}
        description="Set your training start time and end time."
        submitting={updateSquad.isPending}
        onConfirm={handleSaveTime}
      />

      <EditDescriptionModal
        visible={descriptionVisible}
        onClose={() => setDescriptionVisible(false)}
        initialDescription={squad.description ?? ""}
        description={`Tell players what this ${nounLower} is about.`}
        submitting={updateSquad.isPending}
        onConfirm={(description) =>
          updateSquad.mutate(
            { ...buildUpdateBase(), description },
            {
              onSuccess: () => setDescriptionVisible(false),
              onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not save the description.")),
            },
          )
        }
      />
    </View>
  );
}
