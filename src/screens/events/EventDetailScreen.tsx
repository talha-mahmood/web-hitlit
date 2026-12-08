// Event Hub — same tabbed-hub pattern as Game/Tournament's own details
import { useDetailHeaderHeight } from "../../lib/detailHeader";
import ShareButton from "../../components/ShareButton";
import { buildEventShareUrl, shareWithLink } from "../../lib/shareLinks";
// screens (HOME everyone, MANAGE host-only, omitted entirely for non-hosts
// rather than relabeled, since there's no non-host alternative content for
// that slot). Route name/params are unchanged ("EventDetail", { eventId }).
import PullToRefresh from "../../components/PullToRefresh";
import PaymentSection from "../../components/PaymentSection";
import PaymentStar from "../../components/PaymentStar";
import { usePlayerRatingLabel } from "../../hooks/usePlayerRating";
import LifecycleStatusPill, { scheduleLifecycle } from "../../components/LifecycleStatusPill";
import { usePaymentStatusMap } from "../../hooks/usePaymentReceipts";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandGameTile } from "../../components/BrandSportVisual";
import { BrandPill } from "../../components/HomeWideCards";
import { BrandButton } from "../../components/BrandForm";
import { useState } from "react";
import { View, Text, ScrollView, Pressable, Alert, ActivityIndicator, Modal, Switch } from "react-native";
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
import InviteUsersModal from "../../components/InviteUsersModal";
import LocationMapPicker from "../../components/LocationMapPicker";
import { reverseGeocodeViaNominatim } from "../../lib/locationPicker";
import ChatIcon from "../../components/ChatIcon";
import { SkeletonDetailHeader } from "../../components/Skeleton";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { addMinutesWithOverflow, addDays, diffMinutes, dailyHoursForWindow } from "../../lib/gameFormHelpers";
import SelectTimeRangeModal from "../../components/SelectTimeRangeModal";
import EditDescriptionModal from "../../components/EditDescriptionModal";
import { hasEventEnded } from "../../lib/api/events";
import { useDismissedInvites } from "../../lib/useDismissedInvites";
import { PlayerRatingWrap } from "../../components/RatingBadge";

type DetailRoute = RouteProp<CommunityStackParamList, "EventDetail">;
type Nav = NativeStackNavigationProp<CommunityStackParamList, "EventDetail">;

const HUB_TABS = ["HOME", "MANAGE"] as const;
type HubTab = (typeof HUB_TABS)[number];

// ── shared pieces ───────────────────────────────────────────────────────────

function HubTabBar({ tabs, active, onChange }: { tabs: readonly HubTab[]; active: HubTab; onChange: (t: HubTab) => void }) {
  // Brandbook: tabs inside the dark header.
  return (
    <View className="flex-row" style={{ marginTop: 8, marginHorizontal: -16, paddingHorizontal: 16, gap: 18, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)" }}>
      {tabs.map((t) => {
        const isActive = t === active;
        return (
          <Pressable key={t} onPress={() => onChange(t)} style={{ paddingTop: 10 }}>
            <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 15, color: isActive ? "#FFFFFF" : "rgba(255,255,255,0.5)", letterSpacing: 1.4, textTransform: "uppercase" }}>{t}</Text>
            <View style={{ height: 3, marginTop: 8, borderRadius: 2, backgroundColor: isActive ? colors.blaze : "transparent" }} />
          </Pressable>
        );
      })}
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
  name: string | null;
  avatar: string | null;
  isOwner: boolean;
  isHost?: boolean;
  onOpenMenu?: () => void;
  onPressAvatar?: () => void;
  paymentStatus?: "pending" | "approved" | "rejected" | null;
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
// judge fit before approving — mirrors SquadPendingRequestRow (rating + location).
function EventPendingRequestRow({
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
        <Pressable onPress={onReject} disabled={disabled} className="border border-border rounded-[10px] px-3 py-1.5">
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

// Shared by both tabs — each fetches it independently (same cached query
// key), same pattern TournamentHubScreen/GameHubScreen's tabs already use.
function InfoRowB({ icon, title, sub, subColor, onPress, right, first }: { icon: keyof typeof Ionicons.glyphMap; title: string; sub?: string | null; subColor?: string; onPress?: () => void; right?: React.ReactNode; first?: boolean }) {
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      className="flex-row items-center"
      style={{ gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderTopColor: colors.border }}
    >
      <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primaryLight }}>
        <Ionicons name={icon} size={17} color={colors.primaryDark} />
      </View>
      <View className="flex-1">
        <Text className="text-ink font-bold" style={{ fontSize: 13.5 }} numberOfLines={1}>{title}</Text>
        {sub ? <Text style={{ fontSize: 11.5, marginTop: 1, color: subColor ?? colors.muted }} numberOfLines={1}>{sub}</Text> : null}
      </View>
      {right}
    </Pressable>
  );
}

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
  const paymentStatuses = usePaymentStatusMap("event", eventId);
  const myGender = useProfileStore((s) => s.profile?.gender);
  const [codeCopied, setCodeCopied] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [confirmingLocation, setConfirmingLocation] = useState(false);
  const [genderPickerVisible, setGenderPickerVisible] = useState(false);
  const [timePickerVisible, setTimePickerVisible] = useState(false);
  const [descriptionVisible, setDescriptionVisible] = useState(false);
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
  const genderLabel = event.gender === "male" ? "Male Only" : event.gender === "female" ? "Female Only" : canManage ? "Select Gender" : "Everyone";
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
    const dailyHours = dailyHoursForWindow(startTime, endTime);
    const dayEnd = addMinutesWithOverflow(startTime, diffMinutes(startTime, endTime));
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

  // "Request to Join" sends the request straight away — no extra sheet.
  const handleJoin = () => {
    if (!userId || joinEvent.isPending) return;
    handleSubmitJoinRequest("");
  };

  const handleSubmitJoinRequest = (location: string) => {
    if (!userId) return;
    joinEvent.mutate(
      { eventId: event.id, userId, location },
      { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send request. Try again.")) }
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
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: hasJoined ? 40 : 120 }}
      refreshControl={<PullToRefresh refreshing={core.isRefetching} onRefresh={core.refetch} />}
    >

      {/* No Accept/Decline once the event is over, or for a player the
          event's gender rule already keeps out (same rule as the join
          button below) — accepting would only fail or join a past event. */}
      {myEventInvite && !isInviteDismissed(myEventInvite.id) && !hasEnded && !myGenderRestricted && (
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

      <View className="px-3.5" style={{ paddingTop: 20 }}>
        {(() => {
          const lc = scheduleLifecycle(event.event_date, event.start_time, event.end_date, event.end_time);
          return lc ? (
            <View className="flex-row" style={{ marginBottom: 10 }}>
              <LifecycleStatusPill status={lc} />
            </View>
          ) : null;
        })()}
        <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, overflow: "hidden" }}>
          <InfoRowB
            first
            icon="calendar-outline"
            title={dateRange}
            sub={timeNotSet ? (canManage ? "Select Time" : null) : timeLine}
            subColor={timeNotSet ? colors.primaryDark : undefined}
            onPress={canManage ? () => setTimePickerVisible(true) : undefined}
          />
          {(event.location || canManage) && (
            <InfoRowB
              icon="location-outline"
              title={event.location || "Set Location"}
              onPress={canManage ? () => setLocationModalVisible(true) : undefined}
            />
          )}
          {(event.gender !== "mixed" || canManage) && (
            <InfoRowB icon="people-outline" title="Open To" sub={genderLabel} onPress={canManage ? () => setGenderPickerVisible(true) : undefined} />
          )}
          {(isOwner || hasJoined) && (
            <InfoRowB
              icon="copy-outline"
              title="Event ID"
              sub={event.event_code}
              right={
                <Pressable onPress={handleCopyEventCode} hitSlop={8}>
                  <BrandPill label={codeCopied ? "Copied" : "Copy"} kind="soft" />
                </Pressable>
              }
            />
          )}
        </View>
      </View>

      {/* Payment details + receipts (only when the host added payment details). */}
      <PaymentSection entityType="event" entityId={event.id} viewerKey={`${hasJoined}-${hasRequested}`} />

      {(!!event.description || canManage) && (
        <View className="px-3.5 mt-6">
          <Pressable
            disabled={!canManage}
            onPress={() => setDescriptionVisible(true)}
            className="bg-surface border border-border"
            style={{ ...cardShadow, borderRadius: 18, padding: 14 }}
          >
            <View className="flex-row items-center" style={{ gap: 8 }}>
              <Text className="text-ink font-black flex-1" style={{ fontSize: 17 }}>About this event</Text>
              {canManage && !!event.description ? <Ionicons name="create-outline" size={17} color={colors.primaryDark} /> : null}
            </View>
            {event.description ? (
              <Text className="text-ink mt-1.5" style={{ fontSize: 13, lineHeight: 19 }}>{event.description}</Text>
            ) : (
              <Text className="font-bold mt-1.5" style={{ fontSize: 13, color: colors.primaryDark }}>Add Description</Text>
            )}
          </Pressable>
        </View>
      )}

      <View className="px-3.5 mt-6">
        <View className="flex-row items-center mb-3" style={{ gap: 7 }}>
          <Ionicons name="people" size={17} color={colors.primaryDark} />
          <Text className="text-ink font-black flex-1" style={{ fontSize: 18.5 }}>Members · {activeMembers.length}</Text>
        </View>
        <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, overflow: "hidden" }}>
          {activeMembers.map((m, i) => {
            const nm = m.profiles?.full_name ?? "Member";
            const ini = nm.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";
            const role = m.user_id === event.event_owner_id ? "Host" : m.role === "host" ? "Co-host" : null;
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
                  {role ? <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }}>{role}</Text> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
        {(isOwner || hasJoined) && !hasEnded && (
          <BrandButton label="Invite" kind="out" icon="person-add-outline" onPress={() => setShowInviteModal(true)} style={{ marginTop: 12 }} />
        )}
      </View>

      {hasJoined && !isOwner && (
        <View className="px-3.5 mt-4">
          {leaveEvent.isPending ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <BrandButton label="Leave Event" kind="dan" onPress={handleLeave} />
          )}
        </View>
      )}

      {!hasJoined && (
        <View className="px-3.5 mt-6">
          {isBusy ? (
            <ActivityIndicator color={colors.primary} />
          ) : hasRequested ? (
            <View style={{ gap: 8 }}>
              <BrandButton label="Request Sent — Awaiting Host Approval" kind="soft" disabled />
              <BrandButton label="Cancel Request" kind="dan" onPress={handleCancelRequest} />
            </View>
          ) : hasEnded ? (
            <BrandButton label="This Event Has Ended" kind="mute" disabled />
          ) : isClosedToJoins ? (
            <BrandButton label="Event is Closed" kind="mute" disabled />
          ) : myGenderRestricted ? (
            <View className="rounded-xl py-4 items-center px-6" style={{ backgroundColor: colors.surfaceRaised }}>
              <Text className="text-muted font-semibold text-center">
                This event is open to {event.gender === "male" ? "male" : "female"} players only, so you can't request to join.
              </Text>
            </View>
          ) : (
            <BrandButton label="Request to Join" onPress={handleJoin} />
          )}
        </View>
      )}


      <InviteUsersModal
        visible={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        title={`Invite Players · ${event.name}`}
        sentInvite={{ kind: "event", targetId: event.id }}
        excludeIds={[event.event_owner_id, ...event.event_members.filter((m) => m.status === "ACTIVE" || m.status === "PENDING").map((m) => m.user_id)]}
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

      <EditDescriptionModal
        visible={descriptionVisible}
        onClose={() => setDescriptionVisible(false)}
        initialDescription={event.description ?? ""}
        description="Tell players what this event is about."
        submitting={updateEvent.isPending}
        onConfirm={(description) =>
          updateEvent.mutate(
            { ...buildUpdateBase(), description },
            {
              onSuccess: () => setDescriptionVisible(false),
              onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not save the description.")),
            },
          )
        }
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
  const paymentStatuses = usePaymentStatusMap("event", eventId);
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
              userId={m.user_id}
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
  const headerHeight = useDetailHeaderHeight();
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
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Compact header (max ~20% of the screen): back, the event's tile,
          name and one info line, share, chat — then the tabs. */}
      <BrandHeader style={{ paddingTop: insets.top + 6, paddingHorizontal: 16, minHeight: headerHeight, justifyContent: "space-between" }} coverImageUrl={event?.cover_url}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 44 }}>
          <BrandIconButton onPress={() => navigation.goBack()} />
          {event ? <BrandGameTile id={event.id} sport={event.event_type} imageUrl={event.icon_url} size={40} /> : null}
          <View className="flex-1">
            <Text numberOfLines={1} style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 21, lineHeight: 23, color: "#FFFFFF", textTransform: "uppercase", paddingTop: 2 }}>
              {event?.name ?? "Event"}
            </Text>
            {event ? (
              <Text numberOfLines={1} style={{ fontSize: 11.5, color: "rgba(255,255,255,0.72)", marginTop: 1 }}>
                {[
                  hasEventEnded(event.event_date, event.end_date, event.end_time) ? "Ended" : event.join_requests_blocked ? "Closed" : "Open",
                  event.gender === "male" ? "Male Only" : event.gender === "female" ? "Female Only" : "Everyone",
                  formatDateOnly(event.event_date),
                  event.location,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            ) : null}
          </View>
          {event ? (
            <ShareButton
              style={{ height: 34, paddingHorizontal: 11 }}
              onPress={() => shareWithLink(buildEventShareUrl(event.id), `${event.name}${event.event_code ? ` · Event ID: ${event.event_code}` : ""}`)}
            />
          ) : null}
          {canOpenChat && (
            <Pressable
              onPress={() => navigation.navigate("EventChat", { eventId, eventName: event?.name })}
              hitSlop={8}
              accessibilityLabel="Open chat"
              className="items-center justify-center"
              style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.1)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" }}
            >
              <ChatIcon size={20} unreadCount={chatUnreadCount} />
            </Pressable>
          )}
        </View>
        <HubTabBar tabs={tabs} active={activeTab} onChange={setActiveTab} />
      </BrandHeader>
      <View style={{ flex: 1 }}>
        {activeTab === "HOME" && <EventHomeTab eventId={eventId} />}
        {activeTab === "MANAGE" && canManage && <EventManageTab eventId={eventId} />}
      </View>
    </View>
  );
}
