// Event Hub — same tabbed-hub pattern as Game/Tournament's own details
// screens (HOME everyone, MANAGE host-only, omitted entirely for non-hosts
// rather than relabeled, since there's no non-host alternative content for
// that slot). Route name/params are unchanged ("EventDetail", { eventId }).
import { useState } from "react";
import { View, Text, ScrollView, Pressable, Alert, ActivityIndicator, RefreshControl, Modal, Switch } from "react-native";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Clipboard from "expo-clipboard";
import {
  useEventDetail,
  useJoinEvent,
  useLeaveEvent,
  useDisbandEvent,
  useApproveMember,
  useRejectMember,
  useRemoveMember,
  useSetEventJoinBlocked,
  useSetMemberHost,
  useUpdateEvent,
} from "../../hooks/useEvents";
import {
  useCreateEventInvite,
  useMyPendingEventInvite,
  useAcceptEventInvite,
  useDeclineEventInvite,
} from "../../hooks/useInvites";
import { useEventChatUnreadCount } from "../../hooks/useEventMessages";
import { useAuthStore } from "../../store/authStore";
import { useProfileStore } from "../../store/profileStore";
import { colors, primaryButtonShadow, cardShadow } from "../../constants/theme";
import { GENDER_COLORS } from "../../lib/badgeColors";
import GradientFill from "../../components/GradientFill";
import { PillRow } from "../../components/GameFormControls";
import type { CommunityStackParamList } from "../../navigation/CommunityStackNavigator";
import EventJoinRequestModal from "../../components/EventJoinRequestModal";
import InviteUsersModal from "../../components/InviteUsersModal";
import LocationMapPicker from "../../components/LocationMapPicker";
import { reverseGeocodeViaNominatim } from "../../lib/locationPicker";
import ChatIcon from "../../components/ChatIcon";
import { SkeletonDetailHeader } from "../../components/Skeleton";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { addMinutesWithOverflow, addDays, diffHours } from "../../lib/gameFormHelpers";
import SelectTimeRangeModal from "../../components/SelectTimeRangeModal";
import { hasEventEnded } from "../../lib/api/events";
import { useDismissedInvites } from "../../lib/useDismissedInvites";

type DetailRoute = RouteProp<CommunityStackParamList, "EventDetail">;
type Nav = NativeStackNavigationProp<CommunityStackParamList, "EventDetail">;

const HUB_TABS = ["HOME", "MANAGE"] as const;
type HubTab = (typeof HUB_TABS)[number];

// ── shared pieces ───────────────────────────────────────────────────────────

function HubTabBar({ tabs, active, onChange }: { tabs: readonly HubTab[]; active: HubTab; onChange: (t: HubTab) => void }) {
  return (
    <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <View className="flex-row" style={{ paddingHorizontal: 12 }}>
        {tabs.map((t) => {
          const isActive = t === active;
          return (
            <Pressable key={t} onPress={() => onChange(t)} style={{ paddingHorizontal: 10, paddingTop: 12, paddingBottom: 10 }}>
              <Text style={{ fontSize: 12, fontWeight: isActive ? "800" : "600", color: isActive ? colors.ink : colors.muted, letterSpacing: 0.3 }}>{t}</Text>
              <View style={{ height: 2.5, marginTop: 8, borderRadius: 2, backgroundColor: isActive ? colors.ink : "transparent" }} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function HubLoading() {
  return (
    <View className="flex-1 items-center justify-center" style={{ backgroundColor: colors.surface }}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

// start_time/event_date are DATE/TIME columns, display-only — same
// formatter TournamentHubScreen uses for its own date range.
function formatDateOnly(iso: string): string {
  return new Date(iso).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });
}

// start_time is a TIME column ('HH:MM:SS'), combine with event_date for
// display — same formatter TournamentHubScreen uses for its own game/
// tournament time range.
function formatTime(dateStr: string, timeStr: string): string {
  return new Date(`${dateStr}T${timeStr}+05:00`).toLocaleTimeString("en-PK", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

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
  onOpenMenu?: () => void;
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
            style={{ shadowColor: "#0F172A", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 3, elevation: 2 }}
          >
            <Ionicons name="ellipsis-vertical" size={11} color={colors.ink} />
          </Pressable>
        )}
      </Pressable>
      {isOwner ? (
        <GradientFill className="rounded-full px-1.5 py-0.5 mt-1">
          <Text className="text-jazba-white text-xs font-medium">Host</Text>
        </GradientFill>
      ) : isHost ? (
        <GradientFill className="rounded-full px-1.5 py-0.5 mt-1">
          <Text className="text-jazba-white text-xs font-medium">Co-host</Text>
        </GradientFill>
      ) : null}
      <Text className="text-muted text-xs mt-1 text-center" numberOfLines={1}>
        {(name ?? "Member").split(" ")[0]}
      </Text>
    </View>
  );
}

// An event join request shows the requester's location so the host can
// judge fit before approving — mirrors SquadPendingRequestRow minus skill.
function EventPendingRequestRow({
  name,
  avatar,
  location,
  onApprove,
  onReject,
  onPressAvatar,
  disabled,
}: {
  name: string | null;
  avatar: string | null;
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
            {location ?? "Location not set"}
          </Text>
        </View>
        <Pressable onPress={onReject} disabled={disabled} className="border border-border rounded-lg px-3 py-1.5">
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

// Shared by both tabs — each fetches it independently (same cached query
// key), same pattern TournamentHubScreen/GameHubScreen's tabs already use.
function useEventCore(eventId: string) {
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: event, isLoading, error, refetch, isRefetching } = useEventDetail(eventId);
  const isOwner = !!event && event.event_owner_id === userId;
  const myMemberRecord = userId && event ? event.event_members.find((m) => m.user_id === userId && m.status === "ACTIVE") : null;
  const isHost = myMemberRecord?.role === "host";
  const canManage = isOwner || isHost;
  const hasJoined = !!myMemberRecord;
  return { userId, event, isLoading, error, refetch, isRefetching, isOwner, isHost, canManage, hasJoined };
}

// ── HOME ─────────────────────────────────────────────────────────────────────

function EventHomeTab({ eventId }: { eventId: string }) {
  const navigation = useNavigation<Nav>();
  const core = useEventCore(eventId);
  const { userId, isOwner, canManage, hasJoined } = core;
  const myGender = useProfileStore((s) => s.profile?.gender);
  const [codeCopied, setCodeCopied] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [confirmingLocation, setConfirmingLocation] = useState(false);
  const [genderPickerVisible, setGenderPickerVisible] = useState(false);
  const [timePickerVisible, setTimePickerVisible] = useState(false);
  const joinEvent = useJoinEvent();
  const leaveEvent = useLeaveEvent();
  const updateEvent = useUpdateEvent();
  const { data: myEventInvite } = useMyPendingEventInvite(eventId, userId);
  const { isDismissed: isInviteDismissed, dismiss: dismissInvite } = useDismissedInvites();
  const createInvite = useCreateEventInvite(eventId);
  const acceptInvite = useAcceptEventInvite(eventId);
  const declineInvite = useDeclineEventInvite(eventId);

  if (core.isLoading) {
    return (
      <View className="flex-1 bg-app px-4 pt-4">
        <SkeletonDetailHeader />
      </View>
    );
  }
  const { event } = core;
  if (core.error || !event) return null;

  const myPendingRecord = userId ? event.event_members.find((m) => m.user_id === userId && m.status === "PENDING") : null;
  const hasRequested = !!myPendingRecord;
  const isClosedToJoins = event.join_requests_blocked;
  const myGenderRestricted = event.gender !== "mixed" && (!myGender || myGender !== event.gender) && !hasJoined && !hasRequested;
  const dateRange =
    event.end_date && event.end_date !== event.event_date
      ? `${formatDateOnly(event.event_date)} – ${formatDateOnly(event.end_date)}`
      : formatDateOnly(event.event_date);
  const activeMembers = event.event_members.filter((m) => m.status === "ACTIVE");
  const genderLabel = event.gender === "male" ? "Male Only" : event.gender === "female" ? "Female Only" : "Select Gender";
  const genderPillColor = event.gender === "male" ? GENDER_COLORS.male : event.gender === "female" ? GENDER_COLORS.female : canManage ? colors.primary : colors.muted;
  const isBusy = joinEvent.isPending || leaveEvent.isPending;

  const buildUpdateBase = () => ({
    eventId: event.id,
    name: event.name,
    eventType: event.event_type,
    location: event.location ?? "",
    description: event.description ?? "",
    gender: event.gender,
    eventDate: event.event_date,
    startTime: event.start_time,
    endDate: event.end_date,
    endTime: event.end_time,
    dailyHours: event.daily_hours,
  });

  const handleConfirmMapLocation = async (lat: number, lng: number) => {
    setConfirmingLocation(true);
    try {
      const label = await reverseGeocodeViaNominatim(lat, lng);
      updateEvent.mutate({ ...buildUpdateBase(), location: label });
      setLocationModalVisible(false);
    } catch (err) {
      Alert.alert("Error", getFriendlyErrorMessage(err, "Could not look up an address for this location."));
    } finally {
      setConfirmingLocation(false);
    }
  };

  const handleSaveGender = (gender: typeof event.gender) => {
    updateEvent.mutate({ ...buildUpdateBase(), gender });
    setGenderPickerVisible(false);
  };

  // daily_hours stays null until the host actually goes through "Select
  // Time" — the simplified Host Event popup never collects a real daily
  // time, just a silent default, so there's no real value to show here
  // until the host deliberately sets one. Same convention as
  // TournamentHubScreen's timeNotSet.
  const timeNotSet = event.daily_hours == null;
  const timeLine = `${formatTime(event.event_date, event.start_time)} – ${formatTime(event.event_date, event.end_time)}`;
  // Same "ended" rule GameDetailScreen/TournamentHubScreen compute for
  // games/tournaments — events have no separate status value either, so
  // it's derived purely from event_date/end_date/end_time.
  const hasEnded = hasEventEnded(event.event_date, event.end_date, event.end_time);

  const handleSaveTime = (startTime: string, endTime: string) => {
    // The wheel picker now collects a real End Time directly, so it's
    // always saved as-is — no more forcing a multi-day event's end_time to
    // 23:59:59 and discarding whatever the host actually picked. Only the
    // overall end_date needs figuring out: an event already spanning
    // several calendar days (end_date set at creation) keeps that last
    // day; a single-day one only moves to the next day if the picked
    // Start→End window itself crosses midnight.
    const dailyHours = diffHours(startTime, endTime);
    const dayEnd = addMinutesWithOverflow(startTime, dailyHours * 60);
    const isMultiDay = !!event.end_date && event.end_date !== event.event_date;
    const endDateValue = isMultiDay ? event.end_date : dayEnd.daysOverflow > 0 ? addDays(event.event_date, dayEnd.daysOverflow) : null;
    updateEvent.mutate({
      ...buildUpdateBase(),
      startTime: `${startTime}:00`,
      endTime: `${endTime}:00`,
      endDate: endDateValue,
      dailyHours,
    });
    setTimePickerVisible(false);
  };

  const handleCopyEventCode = async () => {
    await Clipboard.setStringAsync(event.event_code);
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 1500);
  };

  const handleAcceptInvite = () => {
    if (!myEventInvite) return;
    acceptInvite.mutate(myEventInvite.id, {
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not accept invite.")),
    });
  };

  const handleDeclineInvite = () => {
    if (!myEventInvite) return;
    Alert.alert("Decline Invite", `Decline the invite to "${event.name}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Decline",
        style: "destructive",
        onPress: () =>
          declineInvite.mutate(myEventInvite.id, {
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not decline invite.")),
          }),
      },
    ]);
  };

  const handleJoin = () => {
    if (!userId) return;
    setShowJoinModal(true);
  };

  const handleSubmitJoinRequest = (location: string) => {
    if (!userId) return;
    joinEvent.mutate(
      { eventId: event.id, userId, location },
      { onSuccess: () => setShowJoinModal(false), onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send request. Try again.")) }
    );
  };

  const handleLeave = () => {
    if (!userId) return;
    Alert.alert("Leave Event", "Are you sure you want to leave?", [
      { text: "Stay", style: "cancel" },
      { text: "Leave", style: "destructive", onPress: () => leaveEvent.mutate({ eventId: event.id, userId }, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not leave. Try again.")) }) },
    ]);
  };

  const handleCancelRequest = () => {
    if (!userId) return;
    Alert.alert("Cancel Request", "Withdraw your request to join this event?", [
      { text: "Keep Request", style: "cancel" },
      { text: "Withdraw", style: "destructive", onPress: () => leaveEvent.mutate({ eventId: event.id, userId }, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not withdraw. Try again.")) }) },
    ]);
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={{ paddingBottom: hasJoined ? 40 : 120 }}
      refreshControl={<RefreshControl refreshing={core.isRefetching} onRefresh={core.refetch} />}
    >
      <LinearGradient
        colors={["#07301D", colors.primaryDark, "#18C66A"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ paddingVertical: 26, paddingHorizontal: 18 }}
      >
        <MaterialCommunityIcons
          name="calendar-star"
          size={90}
          color="white"
          style={{ position: "absolute", right: -16, bottom: -14, opacity: 0.14, transform: [{ rotate: "-10deg" }] }}
        />
        <Text className="text-jazba-white font-extrabold" style={{ fontSize: 22, letterSpacing: 0.4 }} numberOfLines={2}>{event.name}</Text>
        <View className="flex-row flex-wrap mt-3" style={{ gap: 8 }}>
          <View style={{ backgroundColor: "rgba(255,255,255,0.18)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}>
            <Text className="text-jazba-white font-bold" style={{ fontSize: 11 }}>{event.event_type}</Text>
          </View>
          {!hasEnded && isClosedToJoins && (
            <View style={{ backgroundColor: "rgba(0,0,0,0.28)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}>
              <Text className="text-jazba-white font-bold" style={{ fontSize: 11 }}>Closed</Text>
            </View>
          )}
          {hasEnded && (
            <View style={{ backgroundColor: "rgba(0,0,0,0.28)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}>
              <Text className="text-jazba-white font-bold" style={{ fontSize: 11 }}>Ended</Text>
            </View>
          )}
        </View>
        <View className="flex-row items-center mt-3" style={{ gap: 6 }}>
          <Ionicons name="calendar-outline" size={13} color="white" />
          <Text className="text-jazba-white font-semibold" style={{ fontSize: 12 }}>{dateRange}</Text>
        </View>
      </LinearGradient>

      {myEventInvite && !isInviteDismissed(myEventInvite.id) && (
        <View className="mx-5 mt-5 bg-blue-50 border border-blue-200 rounded-2xl p-4">
          <View className="flex-row items-start">
            <Text className="text-ink font-semibold text-sm mb-1 flex-1 pr-2">
              {myEventInvite.profiles?.full_name ?? "The host"} invited you to this event
            </Text>
            <Pressable onPress={() => dismissInvite(myEventInvite.id)} hitSlop={8} className="-mt-1 -mr-1 p-1">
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

      <View className="px-4 pt-4">
        <Text className="font-extrabold" style={{ color: colors.ink, fontSize: 19 }} numberOfLines={2}>{event.name}</Text>
        {/* Host-only placeholder — a member sees nothing at all for a field
            the host hasn't set yet, not even "Set Location". */}
        {(event.location || canManage) && (
          <Pressable disabled={!canManage} onPress={() => setLocationModalVisible(true)} className="self-start">
            <Text className="mt-1" style={{ color: event.location ? colors.muted : colors.primary, fontSize: 13 }} numberOfLines={1}>
              {event.location || "Set Location"}
            </Text>
          </Pressable>
        )}
        <Text className="mt-0.5" style={{ color: colors.muted, fontSize: 13 }}>{dateRange}</Text>
        {(!timeNotSet || canManage) && (
          <Pressable
            disabled={!canManage}
            onPress={() => setTimePickerVisible(true)}
            className="self-start"
          >
            <Text className="mt-0.5" style={{ color: timeNotSet ? colors.primary : colors.muted, fontSize: 13 }}>
              {timeNotSet ? "Select Time" : timeLine}
            </Text>
          </Pressable>
        )}
        {(isOwner || hasJoined) && (
          <View className="flex-row items-center mt-0.5" style={{ gap: 6 }}>
            <Text style={{ color: colors.muted, fontSize: 12 }}>Event ID: {event.event_code}</Text>
            <Pressable
              onPress={handleCopyEventCode}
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
          {(event.gender !== "mixed" || canManage) && (
            <Pressable disabled={!canManage} onPress={() => setGenderPickerVisible(true)} style={{ backgroundColor: genderPillColor, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 }}>
              <Text className="font-bold" style={{ color: "white", fontSize: 11 }}>{genderLabel}</Text>
            </Pressable>
          )}
        </View>
      </View>

      {!!event.description && (
        <View className="px-3.5 mt-6">
          <View className="flex-row items-center bg-surface rounded-2xl p-4" style={{ ...cardShadow, gap: 12 }}>
            <View className="items-center justify-center rounded-full" style={{ width: 40, height: 40, backgroundColor: colors.primaryLight }}>
              <Ionicons name="megaphone-outline" size={19} color={colors.primaryDark} />
            </View>
            <View className="flex-1">
              <Text className="text-ink font-bold text-base mb-1">About this event</Text>
              <Text className="text-muted text-sm leading-relaxed">{event.description}</Text>
            </View>
          </View>
        </View>
      )}

      <View className="px-3.5 mt-6">
        <View className="flex-row items-center justify-between mb-3">
          <Text className="text-ink font-semibold text-sm">Members ({activeMembers.length})</Text>
          {(isOwner || hasJoined) && !hasEnded && (
            <Pressable onPress={() => setShowInviteModal(true)} style={primaryButtonShadow}>
              <LinearGradient
                colors={[colors.primaryDark, "#18C66A"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  borderRadius: 999,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  gap: 4,
                }}
              >
                <Ionicons name="person-add-outline" size={13} color="white" />
                <Text className="text-jazba-white text-xs font-bold">Invite</Text>
              </LinearGradient>
            </Pressable>
          )}
        </View>
        <View className="flex-row flex-wrap" style={{ gap: 12 }}>
          {activeMembers.map((m) => (
            <MemberAvatar
              key={m.id}
              name={m.profiles?.full_name ?? null}
              avatar={m.profiles?.avatar ?? null}
              isOwner={m.user_id === event.event_owner_id}
              isHost={m.role === "host"}
              onPressAvatar={() => navigation.navigate("PlayerProfile", { userId: m.user_id })}
            />
          ))}
        </View>
      </View>

      {hasJoined && !isOwner && (
        <View className="px-3.5 mt-4">
          {leaveEvent.isPending ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <Pressable onPress={handleLeave} className="border border-danger rounded-xl py-4 items-center">
              <Text className="text-danger font-semibold">Leave Event</Text>
            </Pressable>
          )}
        </View>
      )}

      {!hasJoined && (
        <View className="px-3.5 mt-6">
          {isBusy ? (
            <ActivityIndicator color={colors.primary} />
          ) : hasRequested ? (
            <View style={{ gap: 8 }}>
              <View className="bg-orange-50 rounded-xl py-3 items-center">
                <Text className="text-orange-600 font-semibold">Request Sent — Awaiting Host Approval</Text>
              </View>
              <Pressable onPress={handleCancelRequest} className="border border-danger rounded-xl py-3 items-center">
                <Text className="text-danger font-semibold">Cancel Request</Text>
              </Pressable>
            </View>
          ) : hasEnded ? (
            <View className="bg-gray-100 rounded-xl py-4 items-center">
              <Text className="text-muted font-semibold">This Event Has Ended</Text>
            </View>
          ) : isClosedToJoins ? (
            <View className="bg-gray-100 rounded-xl py-4 items-center">
              <Text className="text-muted font-semibold">Event is Closed</Text>
            </View>
          ) : myGenderRestricted ? (
            <View className="bg-gray-100 rounded-xl py-4 items-center px-6">
              <Text className="text-muted font-semibold text-center">
                This event is open to {event.gender === "male" ? "male" : "female"} players only, so you can't request to join.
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

      <EventJoinRequestModal
        visible={showJoinModal}
        onClose={() => setShowJoinModal(false)}
        onSubmit={handleSubmitJoinRequest}
        submitting={joinEvent.isPending}
        title="Request to Join"
        subtitle="The host must approve your request before you're added."
      />

      <InviteUsersModal
        visible={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        title={`Invite Players · ${event.name}`}
        excludeIds={[event.event_owner_id, ...event.event_members.map((m) => m.user_id)]}
        onInvite={async (user) => {
          if (!userId) return;
          await createInvite.mutateAsync({ invitedUserId: user.id, invitedBy: userId });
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
            <LocationMapPicker onConfirm={handleConfirmMapLocation} confirming={confirmingLocation} selectedLabel={event.location} />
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
              value={event.gender}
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
        initialStartTime={event.start_time}
        initialEndTime={event.end_time}
        description="Set your event's start time and end time."
        submitting={updateEvent.isPending}
        onConfirm={handleSaveTime}
      />
    </ScrollView>
  );
}

// ── MANAGE ───────────────────────────────────────────────────────────────────

// A danger-tinted action row — icon chip, title/subtitle, a trailing control
// (switch or chevron) — used for both "Block New Join Requests" and "Delete
// This Event" on the Manage tab, matching the same card style a Squad/Team's
// own Manage tab uses.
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

function EventManageTab({ eventId }: { eventId: string }) {
  const navigation = useNavigation<Nav>();
  const core = useEventCore(eventId);
  const { canManage } = core;
  const approveMember = useApproveMember(eventId);
  const rejectMember = useRejectMember(eventId);
  const removeMember = useRemoveMember(eventId);
  const setMemberHost = useSetMemberHost(eventId);
  const setJoinBlocked = useSetEventJoinBlocked();
  const disbandEvent = useDisbandEvent();

  if (core.isLoading) return <HubLoading />;
  const { event } = core;
  if (core.error || !event || !canManage) return null;

  const pendingRequests = event.event_members.filter((m) => m.status === "PENDING");
  const activeMembers = event.event_members.filter((m) => m.status === "ACTIVE");
  const isApprovingOrRejecting = approveMember.isPending || rejectMember.isPending || removeMember.isPending;

  const handleToggleJoinBlocked = () => {
    const nextBlocked = !event.join_requests_blocked;
    Alert.alert(
      nextBlocked ? "Block New Join Requests?" : "Unblock New Join Requests?",
      nextBlocked ? "No one will be able to request to join this event until you unblock it." : "Players will be able to request to join this event again.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: nextBlocked ? "Block" : "Unblock",
          style: nextBlocked ? "destructive" : "default",
          onPress: () => setJoinBlocked.mutate({ eventId: event.id, blocked: nextBlocked }, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not update this setting. Try again.")) }),
        },
      ]
    );
  };

  const handleApprove = (eventMemberId: string, name: string | null) => {
    approveMember.mutate(eventMemberId, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, `Could not approve ${name ?? "member"}.`)) });
  };

  const handleReject = (eventMemberId: string, name: string | null) => {
    Alert.alert("Reject Request", `Reject ${name ?? "this player"}'s request to join?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Reject", style: "destructive", onPress: () => rejectMember.mutate(eventMemberId, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not reject request.")) }) },
    ]);
  };

  const handleRemove = (eventMemberId: string, name: string | null) => {
    Alert.alert("Remove Member", `Remove ${name ?? "this member"} from the event? They won't be able to rejoin without sending a new request.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => removeMember.mutate(eventMemberId, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not remove member.")) }) },
    ]);
  };

  const handleManageMember = (eventMemberId: string, name: string | null, currentlyHost: boolean) => {
    const label = name ?? "this member";
    Alert.alert(
      currentlyHost ? "Remove as Co-host?" : "Make Co-host?",
      currentlyHost ? `${label} will lose co-host privileges and go back to being a regular member.` : `${label} will be able to manage members, edit the event, and everything else a co-host can do.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: currentlyHost ? "Remove Co-host" : "Make Co-host",
          style: currentlyHost ? "destructive" : "default",
          onPress: () => setMemberHost.mutate({ eventMemberId, isHost: !currentlyHost }, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not update co-host status.")) }),
        },
      ]
    );
  };

  const handleOpenMemberMenu = (eventMemberId: string, name: string | null, currentlyHost: boolean) => {
    Alert.alert(name ?? "Member", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: currentlyHost ? "Remove as Co-host" : "Make Co-host", onPress: () => handleManageMember(eventMemberId, name, currentlyHost) },
      { text: "Remove Member", style: "destructive", onPress: () => handleRemove(eventMemberId, name) },
    ]);
  };

  const handleDisband = () => {
    Alert.alert("Delete Event", "This will permanently delete the event for everyone. This cannot be undone.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => disbandEvent.mutate(event.id, { onSuccess: () => navigation.goBack(), onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not delete event.")) }),
      },
    ]);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 16 }}>
      <ManageActionRow
        icon="person-remove-outline"
        title="Block New Join Requests"
        subtitle="Prevent new users from requesting to join"
        disabled={setJoinBlocked.isPending}
        right={
          setJoinBlocked.isPending ? (
            <ActivityIndicator size="small" color={colors.danger} />
          ) : (
            <Switch
              value={event.join_requests_blocked}
              onValueChange={handleToggleJoinBlocked}
              disabled={setJoinBlocked.isPending}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor="white"
            />
          )
        }
      />

      {disbandEvent.isPending ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <ManageActionRow
          icon="trash-outline"
          title="Delete This Event"
          subtitle="Permanently delete this event"
          onPress={handleDisband}
          right={<Ionicons name="chevron-forward" size={18} color={colors.muted} />}
        />
      )}

      {pendingRequests.length > 0 && (
        <View>
          <Text className="text-ink font-semibold text-sm mb-1">Join Requests ({pendingRequests.length})</Text>
          <Text className="text-muted text-xs mb-2">Approve members before they're added to the event.</Text>
          {pendingRequests.map((m) => (
            <EventPendingRequestRow
              key={m.id}
              name={m.profiles?.full_name ?? null}
              avatar={m.profiles?.avatar ?? null}
              location={m.location ?? m.profiles?.city ?? null}
              disabled={isApprovingOrRejecting}
              onApprove={() => handleApprove(m.id, m.profiles?.full_name ?? null)}
              onReject={() => handleReject(m.id, m.profiles?.full_name ?? null)}
              onPressAvatar={() => navigation.navigate("PlayerProfile", { userId: m.user_id })}
            />
          ))}
        </View>
      )}

      <View>
        <Text className="text-ink font-semibold text-sm mb-3">Manage Members</Text>
        <View className="flex-row flex-wrap" style={{ gap: 12 }}>
          {activeMembers.map((m) => {
            const rowIsOwner = m.user_id === event.event_owner_id;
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
  );
}

// ── screen ───────────────────────────────────────────────────────────────────

export default function EventDetailScreen() {
  const { params } = useRoute<DetailRoute>();
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const eventId = params.eventId;
  const [activeTab, setActiveTab] = useState<HubTab>("HOME");

  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: event } = useEventDetail(eventId);
  const { data: chatUnreadCount } = useEventChatUnreadCount(eventId, userId);
  const isOwner = !!event && event.event_owner_id === userId;
  const myMemberRecord = userId && event ? event.event_members.find((m) => m.user_id === userId && m.status === "ACTIVE") : null;
  const isHost = myMemberRecord?.role === "host";
  const canManage = isOwner || isHost;
  const hasJoined = !!myMemberRecord;
  const canOpenChat = isOwner || hasJoined;
  const tabs: readonly HubTab[] = canManage ? HUB_TABS : (["HOME"] as const);

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <View className="flex-row items-center px-4 pb-3" style={{ paddingTop: insets.top + 10, backgroundColor: colors.surface }}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} className="mr-3">
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <Text className="font-extrabold flex-1 text-center" style={{ color: colors.ink, fontSize: 17, marginRight: canOpenChat ? 0 : 22 }}>
          Event
        </Text>
        {canOpenChat && (
          <Pressable onPress={() => navigation.navigate("EventChat", { eventId, eventName: event?.name })} hitSlop={8} className="ml-3">
            <ChatIcon size={22} unreadCount={chatUnreadCount} />
          </Pressable>
        )}
      </View>
      <HubTabBar tabs={tabs} active={activeTab} onChange={setActiveTab} />
      <View style={{ flex: 1 }}>
        {activeTab === "HOME" && <EventHomeTab eventId={eventId} />}
        {activeTab === "MANAGE" && canManage && <EventManageTab eventId={eventId} />}
      </View>
    </View>
  );
}
