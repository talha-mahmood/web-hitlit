import { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, ScrollView, Pressable, Alert, ActivityIndicator, RefreshControl, Modal, Switch } from "react-native";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused, useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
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
} from "../../hooks/useSquads";
import LocationMapPicker from "../../components/LocationMapPicker";
import { reverseGeocodeViaNominatim } from "../../lib/locationPicker";
import { useSquadChatUnreadCount } from "../../hooks/useSquadMessages";
import { usePendingSquadInvites, useRespondToSquadInvite, useMyOwnedSquads } from "../../hooks/useSquadTeamFill";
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
import JoinRequestModal from "../../components/JoinRequestModal";
import InviteUsersModal from "../../components/InviteUsersModal";
import AddMemberByIdModal from "../../components/AddMemberByIdModal";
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
import { classifySportKind } from "../../lib/genericSportStats";
import ChatIcon from "../../components/ChatIcon";
import { SkeletonDetailHeader } from "../../components/Skeleton";
import type { Database } from "../../types/database.types";
import { SQUAD_SKILL_COLORS, GENDER_COLORS } from "../../lib/badgeColors";
import { getSportIcon } from "../../lib/sportIcons";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { useDismissedInvites } from "../../lib/useDismissedInvites";
import { hasSquadEnded } from "../../lib/api/squads";
import { TIME_SLOTS, addMinutesWithOverflow, addDays } from "../../lib/gameFormHelpers";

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
  name,
  avatar,
  isOwner,
  isHost,
  onOpenMenu,
  onPressAvatar,
}: {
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
        {avatar ? (
          <Image source={{ uri: avatar }} className="w-12 h-12 rounded-full bg-primary-light" />
        ) : (
          <View className="w-12 h-12 rounded-full bg-primary-light items-center justify-center">
            <Text className="text-primary font-bold text-base">{initials}</Text>
          </View>
        )}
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
// shows the requester's skill level and location so the captain can judge
// fit before approving — that's the whole point of squads having those
// fields at all.
function SquadPendingRequestRow({
  name,
  avatar,
  skill,
  location,
  onApprove,
  onReject,
  onPressAvatar,
  disabled,
}: {
  name: string | null;
  avatar: string | null;
  skill: string | null;
  location: string | null;
  onApprove: () => void;
  onReject: () => void;
  onPressAvatar?: () => void;
  disabled: boolean;
}) {
  const initials = (name ?? "?").charAt(0).toUpperCase();
  return (
    <View className="py-3 border-b border-border">
      <View className="flex-row items-center" style={{ gap: 12 }}>
        <Pressable onPress={onPressAvatar} disabled={!onPressAvatar}>
          {avatar ? (
            <Image source={{ uri: avatar }} className="w-10 h-10 rounded-full bg-primary-light" />
          ) : (
            <View className="w-10 h-10 rounded-full bg-primary-light items-center justify-center">
              <Text className="text-primary font-bold">{initials}</Text>
            </View>
          )}
        </Pressable>
        <View className="flex-1">
          <Text className="text-ink font-medium text-sm" numberOfLines={1}>
            {name ?? "Player"}
          </Text>
          <Text className="text-muted text-xs mt-0.5" numberOfLines={1}>
            {skillLabel(skill)} · {location ?? "Location not set"}
          </Text>
        </View>
        <Pressable
          onPress={onReject}
          disabled={disabled}
          className="border border-border rounded-lg px-3 py-1.5"
        >
          <Text className="text-muted text-xs font-semibold">Reject</Text>
        </Pressable>
        <Pressable onPress={onApprove} disabled={disabled}>
          <GradientFill className="rounded-lg px-3 py-1.5">
            <Text className="text-jazba-white text-xs font-semibold">Approve</Text>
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
  const focused = useIsFocused();
  const userId = useAuthStore((s) => s.session?.user.id);
  const myGender = useProfileStore((s) => s.profile?.gender);
  const [codeCopied, setCodeCopied] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showAddByIdModal, setShowAddByIdModal] = useState(false);
  // Challenge flow — only reachable via showChallengeCta (opened from the
  // Challenge a Team list), same hooks/modals that screen itself uses.
  const [challengeManagerModalVisible, setChallengeManagerModalVisible] = useState(false);
  const [challengeComposerVisible, setChallengeComposerVisible] = useState(false);
  const pendingChallengeAfterTeamCreate = useRef(false);
  // A join-request notification sends the host straight to Manage instead
  // of defaulting to Home — see notificationTarget.ts.
  const [teamTab, setTeamTab] = useState<SquadTeamTab>(params.initialTab === "manage" ? "manage" : "detail");
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [confirmingLocation, setConfirmingLocation] = useState(false);
  const [levelPickerVisible, setLevelPickerVisible] = useState(false);
  const [genderPickerVisible, setGenderPickerVisible] = useState(false);
  const [timePickerVisible, setTimePickerVisible] = useState(false);
  const [draftStartTime, setDraftStartTime] = useState("09:00");
  const [draftHoursPerDay, setDraftHoursPerDay] = useState(2);
  const updateSquad = useUpdateSquad();

  const { data: squad, isLoading, error, refetch, isRefetching } = useSquadDetail(params.squadId);
  const { data: chatUnreadCount } = useSquadChatUnreadCount(squad?.id, userId);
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
  const { data: gameInvites } = usePendingSquadInvites(params.squadId);
  const respondToGameInvite = useRespondToSquadInvite(params.squadId);
  const { data: myManagedTeams = [], refetch: refetchMyManagedTeams } = useMyOwnedSquads(params.showChallengeCta ? userId : undefined);
  const myManagedTeamIds = useMemo(() => myManagedTeams.map((t) => t.id).sort(), [myManagedTeams]);
  const { data: myChallenges = [] } = useTeamChallenges(params.showChallengeCta ? myManagedTeamIds : []);

  // Resumes "Challenge" automatically once the user comes back here having
  // just created a matching team via TeamManagerRequiredModal's "Create
  // Team" button — same pattern ChallengeTeamsScreen uses for its own list.
  useEffect(() => {
    if (!params.showChallengeCta || !focused) return;
    void refetchMyManagedTeams();
  }, [focused, params.showChallengeCta, refetchMyManagedTeams]);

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
        <Text className="text-ink font-semibold text-base mb-2">Not found</Text>
        <Pressable onPress={() => navigation.goBack()}>
          <Text className="text-primary font-medium">Go back</Text>
        </Pressable>
      </View>
    );
  }

  const activeMembers = squad.squad_members.filter((m) => m.status === "ACTIVE");
  const emptySlots = squad.max_players ? Math.max(0, squad.max_players - activeMembers.length) : 0;
  const isFull = !!squad.max_players && activeMembers.length >= squad.max_players;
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

  const handleSaveTime = () => {
    // Mirrors the exact single-day/multi-day end-time convention the
    // training camp was created with (CreateSquadScreen.tsx) — a single-
    // day camp's end_time is start + hours/day; a multi-day camp's own
    // end_time stays fixed at 23:59:59 on its last day regardless, since
    // daily_hours there just describes each day's recurring window. A camp
    // created before this feature existed has no start_date at all — give
    // it today's date rather than silently no-oping.
    const baseDate = squad.start_date ?? todayIso();
    const isMultiDay = !!squad.end_date && squad.end_date !== baseDate;
    const dayEnd = addMinutesWithOverflow(draftStartTime, draftHoursPerDay * 60);
    const endDateValue = isMultiDay ? squad.end_date : dayEnd.daysOverflow > 0 ? addDays(baseDate, dayEnd.daysOverflow) : null;
    const endTimeValue = isMultiDay ? "23:59:59" : `${dayEnd.time}:00`;
    updateSquad.mutate(
      {
        ...buildUpdateBase(),
        startDate: baseDate,
        startTime: `${draftStartTime}:00`,
        endTime: endTimeValue,
        endDate: endDateValue,
        dailyHours: draftHoursPerDay,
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

  const handleJoin = () => {
    if (!userId) return;
    setShowJoinModal(true);
  };

  const handleSubmitJoinRequest = (
    skillLevel: Database["public"]["Enums"]["skill_level_type"],
    location: string
  ) => {
    if (!userId) return;
    joinSquad.mutate(
      { squadId: squad.id, userId, skillLevel, location },
      {
        onSuccess: () => setShowJoinModal(false),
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
  const challengeOpponent: SquadListItem | null = params.showChallengeCta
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
    Alert.alert(`Disband ${screenLabel}`, `This will permanently disband the ${nounLower} for everyone. This cannot be undone.`, [
      { text: "Keep", style: "cancel" },
      {
        text: "Disband",
        style: "destructive",
        onPress: () => {
          disbandSquad.mutate(squad.id, {
            onSuccess: () => navigation.goBack(),
            onError: (err) =>
              Alert.alert("Error", getFriendlyErrorMessage(err, "Could not disband.")),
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
  const squadSkillLabel = squad.skill_level ? skillLabel(squad.skill_level) : "Select Level";
  const squadSkillColor = squad.skill_level ? SQUAD_SKILL_COLORS[squad.skill_level] : canManage ? colors.primary : colors.muted;
  const genderLabel = squad.gender === "male" ? "Male Only" : squad.gender === "female" ? "Female Only" : "Select Gender";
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

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      {/* Same plain top bar + underlined tab bar shell EventDetailScreen
          uses — the gradient hero lives inside the scrollable content below,
          not fixed behind this bar. */}
      <View className="flex-row items-center px-4 pb-3" style={{ paddingTop: insets.top + 10, backgroundColor: colors.surface }}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} className="mr-3">
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <Text className="font-extrabold flex-1 text-center" style={{ color: colors.ink, fontSize: 17, marginRight: isOwner || hasJoined ? 0 : 22 }}>
          {screenLabel}
        </Text>
        {(isOwner || hasJoined) && (
          <Pressable
            onPress={() => navigation.navigate("SquadChat", { squadId: squad.id, squadName: squad.name })}
            hitSlop={8}
            className="ml-3"
          >
            <ChatIcon size={22} unreadCount={chatUnreadCount} />
          </Pressable>
        )}
      </View>

      <SquadTeamTabBar
        value={teamTab}
        onChange={setTeamTab}
        showStatistics={teamSportKind === "cricket"}
        showManage={canManage}
        fullTeamTabs={isTeamGroup}
      />

      {effectiveTeamTab === "detail" && (
      <>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: hasJoined ? 40 : 120 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
      >
        <LinearGradient
          colors={["#07301D", colors.primaryDark, "#18C66A"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ paddingVertical: 26, paddingHorizontal: 18 }}
        >
          {sportIconInfo && (
            <MaterialCommunityIcons
              name={sportIconInfo.icon}
              size={90}
              color="white"
              style={{ position: "absolute", right: -16, bottom: -14, opacity: 0.14, transform: [{ rotate: "-10deg" }] }}
            />
          )}
          <Text className="text-jazba-white font-extrabold" style={{ fontSize: 22, letterSpacing: 0.4 }} numberOfLines={2}>{squad.name}</Text>
          <View className="flex-row flex-wrap mt-3" style={{ gap: 8 }}>
            {squad.sports?.name && (
              <View style={{ backgroundColor: "rgba(255,255,255,0.18)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}>
                <Text className="text-jazba-white font-bold" style={{ fontSize: 11 }}>{squad.sports.name}</Text>
              </View>
            )}
            {!!squad.training_camp_type && (
              <View style={{ backgroundColor: "rgba(255,255,255,0.18)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}>
                <Text className="text-jazba-white font-bold" style={{ fontSize: 11 }}>{squad.training_camp_type}</Text>
              </View>
            )}
            {!hasEnded && isClosedToJoins && (
              <View style={{ backgroundColor: "rgba(0,0,0,0.28)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}>
                <Text className="text-jazba-white font-bold" style={{ fontSize: 11 }}>Full</Text>
              </View>
            )}
            {hasEnded && (
              <View style={{ backgroundColor: "rgba(0,0,0,0.28)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}>
                <Text className="text-jazba-white font-bold" style={{ fontSize: 11 }}>Ended</Text>
              </View>
            )}
          </View>
          {!!dateRange && (
            <View className="flex-row items-center mt-3" style={{ gap: 6 }}>
              <Ionicons name="calendar-outline" size={13} color="white" />
              <Text className="text-jazba-white font-semibold" style={{ fontSize: 12 }}>{dateRange}</Text>
            </View>
          )}
        </LinearGradient>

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

        {/* Squad details — shown inline, same as Event/Tournament's own hub
            (no collapsible accordion hiding them behind a tap). */}
        <View className="px-4 pt-4">
          <Text className="font-extrabold" style={{ color: colors.ink, fontSize: 19 }} numberOfLines={2}>{squad.name}</Text>
          {/* Host-only placeholder — a member sees nothing at all for a
              field the host hasn't set yet, not even "Set Location". */}
          {(squad.location || canManage) && (
            <Pressable disabled={!canManage} onPress={() => setLocationModalVisible(true)} className="self-start">
              <Text className="mt-1" style={{ color: squad.location ? colors.muted : colors.primary, fontSize: 13 }} numberOfLines={1}>
                {squad.location || "Set Location"}
              </Text>
            </Pressable>
          )}
          {isTrainingCamp && (!timeNotSet || canManage) && (
            <Pressable
              disabled={!canManage}
              onPress={() => {
                setDraftStartTime((squad.start_time ?? "09:00").slice(0, 5));
                setDraftHoursPerDay(squad.daily_hours ?? 2);
                setTimePickerVisible(true);
              }}
              className="self-start"
            >
              <Text className="mt-0.5" style={{ color: timeNotSet ? colors.primary : colors.muted, fontSize: 13 }}>
                {timeNotSet ? "Select Time" : timeLine}
              </Text>
            </Pressable>
          )}
          {/* The ID/code is only meaningful (and only shown) to people
              already in the squad — a non-member has nothing to do with it. */}
          {(isOwner || hasJoined) && (
            <View className="flex-row items-center mt-0.5" style={{ gap: 6 }}>
              <Text style={{ color: colors.muted, fontSize: 12 }}>{screenLabel} ID: {squad.squad_code}</Text>
              <Pressable
                onPress={handleCopySquadCode}
                hitSlop={8}
                className="flex-row items-center px-2 py-1 rounded-lg bg-surface"
                style={{ gap: 4, borderWidth: 1, borderColor: colors.border }}
              >
                <Ionicons name={codeCopied ? "checkmark" : "copy-outline"} size={12} color={codeCopied ? colors.primary : colors.muted} />
                <Text className={`text-xs font-medium ${codeCopied ? "text-primary" : "text-muted"}`}>{codeCopied ? "Copied" : "Copy"}</Text>
              </Pressable>
            </View>
          )}
          <View className="flex-row flex-wrap mt-2" style={{ gap: 8 }}>
            {(!!squad.skill_level || canManage) && (
              <Pressable disabled={!canManage} onPress={() => setLevelPickerVisible(true)} style={{ backgroundColor: squadSkillColor, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                <Text className="font-bold" style={{ color: "white", fontSize: 11 }}>{squadSkillLabel}</Text>
              </Pressable>
            )}
            {(squad.gender !== "mixed" || canManage) && (
              <Pressable disabled={!canManage} onPress={() => setGenderPickerVisible(true)} style={{ backgroundColor: genderPillColor, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
                <Text className="font-bold" style={{ color: "white", fontSize: 11 }}>{genderLabel}</Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Description */}
        {!!squad.description && (
          <View className="px-3.5 mt-6">
            <View className="flex-row items-center bg-surface rounded-2xl p-4" style={{ ...cardShadow, gap: 12 }}>
              <View
                className="items-center justify-center rounded-full"
                style={{ width: 40, height: 40, backgroundColor: colors.primaryLight }}
              >
                <Ionicons name="megaphone-outline" size={19} color={colors.primaryDark} />
              </View>
              <View className="flex-1">
                <Text className="text-ink font-bold text-base mb-1">About this {nounLower}</Text>
                <Text className="text-muted text-sm leading-relaxed">{squad.description}</Text>
              </View>
            </View>
          </View>
        )}

        {/* Members */}
        <View className="px-3.5 mt-6">
          <View className="flex-row items-center justify-between mb-3">
            <Text className="text-ink font-semibold text-sm">
              Members ({activeMembers.length}{squad.max_players ? `/${squad.max_players}` : ""})
            </Text>
            {!!squad.max_players && (
              emptySlots > 0 ? (
                <View className="bg-green-50 px-2 py-0.5 rounded-full">
                  <Text className="text-primary text-xs font-medium">
                    {emptySlots} spot{emptySlots !== 1 ? "s" : ""} left
                  </Text>
                </View>
              ) : (
                <View className="bg-red-50 px-2 py-0.5 rounded-full">
                  <Text className="text-red-600 text-xs font-medium">Full</Text>
                </View>
              )
            )}
          </View>
          {(isOwner || hasJoined) && !hasEnded && (
            <View className="flex-row items-center justify-end mb-3" style={{ gap: 8 }}>
              <Pressable onPress={() => setShowInviteModal(true)} style={primaryButtonShadow}>
                <LinearGradient
                  colors={[colors.primaryDark, "#18C66A"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    borderRadius: 999,
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    gap: 6,
                  }}
                >
                  <Ionicons name="person-add-outline" size={16} color="white" />
                  <Text className="text-jazba-white text-sm font-bold">Invite Players</Text>
                </LinearGradient>
              </Pressable>
            </View>
          )}
          <View className="flex-row flex-wrap" style={{ gap: 12 }}>
            {activeMembers.map((m) => (
              <MemberAvatar
                key={m.id}
                name={m.profiles?.full_name ?? null}
                avatar={m.profiles?.avatar ?? null}
                isOwner={m.user_id === squad.squad_owner_id}
                isHost={m.role === "host"}
                onPressAvatar={() => navigation.navigate("PlayerProfile", { userId: m.user_id })}
              />
            ))}
            {Array.from({ length: Math.min(emptySlots, 8) }).map((_, i) => (
              <EmptySlot key={`empty-${i}`} />
            ))}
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
              <Pressable onPress={handleLeave} className="border border-danger rounded-xl py-4 items-center">
                <Text className="text-danger font-semibold">Leave {screenLabel}</Text>
              </Pressable>
            )}
          </View>
        )}
      </ScrollView>

      {/* CTA — only for people who aren't members yet (Delete/Leave moved
          inline above, under "Captained by"). */}
      {!hasJoined && (
      <View className="absolute bottom-0 left-0 right-0 bg-surface border-t border-border px-3.5 pt-3 pb-3">
        {params.showChallengeCta ? (
          challengePending ? (
            <View className="bg-gray-100 rounded-xl py-4 items-center">
              <Text className="text-muted font-semibold">Challenge Pending</Text>
            </View>
          ) : (
            <Pressable onPress={handleChallenge} style={primaryButtonShadow}>
              <GradientFill className="rounded-xl py-4 items-center">
                <Text className="text-jazba-white font-semibold text-base">Challenge</Text>
              </GradientFill>
            </Pressable>
          )
        ) : isBusy ? (
          <ActivityIndicator color={colors.primary} />
        ) : hasRequested ? (
          <View style={{ gap: 8 }}>
            <View className="bg-orange-50 rounded-xl py-3 items-center">
              <Text className="text-orange-600 font-semibold">
                Request Sent — Awaiting Captain Approval
              </Text>
            </View>
            <Pressable
              onPress={handleCancelRequest}
              className="border border-danger rounded-xl py-3 items-center"
            >
              <Text className="text-danger font-semibold">Cancel Request</Text>
            </Pressable>
          </View>
        ) : hasEnded ? (
          <View className="bg-gray-100 rounded-xl py-4 items-center">
            <Text className="text-muted font-semibold">This {screenLabel} Has Ended</Text>
          </View>
        ) : isClosedToJoins ? (
          <View className="bg-gray-100 rounded-xl py-4 items-center">
            <Text className="text-muted font-semibold">{screenLabel} is Full</Text>
          </View>
        ) : isGenderRestricted ? (
          <View className="bg-gray-100 rounded-xl py-4 items-center px-6">
            <Text className="text-muted font-semibold text-center">
              This {nounLower} is open to {squad.gender === "male" ? "male" : "female"} players only, so you can't
              request to join.
            </Text>
          </View>
        ) : (
          <Pressable onPress={handleJoin} style={primaryButtonShadow}>
            <GradientFill className="rounded-xl py-4 items-center">
              <Text className="text-jazba-white font-semibold text-base">Request to Join</Text>
            </GradientFill>
          </Pressable>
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
                    <Text className="text-muted text-xs mt-0.5">{invite.games?.game_type === "TOURNAMENT" ? "Tournament" : "Game"}</Text>
                  </View>
                  <Pressable onPress={() => handleRespondGameInvite(invite.id, false)} disabled={respondToGameInvite.isPending} className="rounded-lg px-3 py-2 bg-gray-100">
                    <Text className="text-muted text-xs font-semibold">Decline</Text>
                  </Pressable>
                  <Pressable onPress={() => handleRespondGameInvite(invite.id, true)} disabled={respondToGameInvite.isPending} style={primaryButtonShadow}>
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
                  skill={m.skill_level ?? m.profiles?.skill_level ?? null}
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
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-ink font-semibold text-sm">Manage Members</Text>
              {!hasEnded && (
                <Pressable
                  onPress={() => setShowAddByIdModal(true)}
                  className="flex-row items-center rounded-full border border-primary"
                  style={{ paddingHorizontal: 12, paddingVertical: 9, gap: 5 }}
                >
                  <Ionicons name="key-outline" size={14} color={colors.primary} />
                  <Text className="text-primary text-xs font-bold">Add by ID</Text>
                </Pressable>
              )}
            </View>
            <View className="flex-row flex-wrap" style={{ gap: 12 }}>
              {activeMembers.map((m) => {
                const rowIsOwner = m.user_id === squad.squad_owner_id;
                return (
                  <MemberAvatar
                    key={m.id}
                    name={m.profiles?.full_name ?? null}
                    avatar={m.profiles?.avatar ?? null}
                    isOwner={rowIsOwner}
                    isHost={m.role === "host"}
                    onOpenMenu={!rowIsOwner && !isApprovingOrRejecting ? () => handleOpenMemberMenu(m.id, m.profiles?.full_name ?? null, m.role === "host") : undefined}
                    onPressAvatar={() => navigation.navigate("PlayerProfile", { userId: m.user_id })}
                  />
                );
              })}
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

      <JoinRequestModal
        visible={showJoinModal}
        onClose={() => setShowJoinModal(false)}
        onSubmit={handleSubmitJoinRequest}
        submitting={joinSquad.isPending}
        title="Request to Join"
        subtitle="The captain must approve your request before you're added."
      />

      <InviteUsersModal
        visible={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        title={`Invite Players · ${squad.name}`}
        excludeIds={[squad.squad_owner_id, ...squad.squad_members.map((m) => m.user_id)]}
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
          // showChallengeCta is only ever set from ChallengeTeamsScreen,
          // which lives in HomeStackNavigator — "TeamChallenges" is a real
          // screen there even though it isn't part of SquadsStackParamList
          // (the type this file's own Nav is declared against).
          (navigation.navigate as (screen: string, params?: unknown) => void)("TeamChallenges", undefined);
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

      <Modal visible={timePickerVisible} animationType="fade" transparent onRequestClose={() => setTimePickerVisible(false)}>
        <View className="flex-1 items-center justify-center px-6" style={{ backgroundColor: "rgba(0,0,0,0.45)" }}>
          <View className="w-full rounded-3xl p-5" style={{ backgroundColor: colors.surface, maxWidth: 380, ...cardShadow }}>
            <Text className="font-extrabold mb-3" style={{ color: colors.ink, fontSize: 18 }}>Select Time</Text>
            <Text className="font-semibold mb-2" style={{ color: colors.muted, fontSize: 12 }}>Start Time</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {TIME_SLOTS.map((slot) => {
                const selected = draftStartTime === slot.value;
                return (
                  <Pressable
                    key={slot.value}
                    onPress={() => setDraftStartTime(slot.value)}
                    className="rounded-xl px-3 py-2"
                    style={{ borderWidth: 1.5, borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primaryLight : colors.surface }}
                  >
                    <Text className="text-xs font-semibold" style={{ color: selected ? colors.primaryDark : colors.ink }}>{slot.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Text className="font-semibold mb-2 mt-4" style={{ color: colors.muted, fontSize: 12 }}>Hours per Day</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => {
                const selected = draftHoursPerDay === n;
                return (
                  <Pressable
                    key={n}
                    onPress={() => setDraftHoursPerDay(n)}
                    className="rounded-xl px-3.5 py-2 items-center"
                    style={{ borderWidth: 1.5, borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primaryLight : colors.surface, minWidth: 40 }}
                  >
                    <Text className="text-xs font-semibold" style={{ color: selected ? colors.primaryDark : colors.ink }}>{n}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View className="flex-row justify-end mt-4" style={{ gap: 20 }}>
              <Pressable onPress={() => setTimePickerVisible(false)} hitSlop={8}>
                <Text className="font-bold text-sm" style={{ color: colors.muted }}>Cancel</Text>
              </Pressable>
              <Pressable onPress={handleSaveTime} hitSlop={8}>
                <Text className="font-bold text-sm" style={{ color: colors.primary }}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
