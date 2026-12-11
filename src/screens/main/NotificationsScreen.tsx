import PullToRefresh from "../../components/PullToRefresh";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchChallengeTeamNames } from "../../lib/api/teamChallenges";
import { collapseNotifications } from "../../lib/collapseNotifications";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandPill } from "../../components/HomeWideCards";
import { View, Text, FlatList, Pressable, ActivityIndicator, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, type CompositeNavigationProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import type { MainTabParamList } from "../../navigation/MainTabNavigator";
import { useAuthStore } from "../../store/authStore";
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
  useDeleteNotification,
  useDeleteAllNotifications,
} from "../../hooks/useNotifications";
import {
  useAcceptTeamInvite,
  useDeclineTeamInvite,
  useAcceptSquadInviteFromNotification,
  useDeclineSquadInviteFromNotification,
  useTeamInviteStatuses,
  useSquadInviteStatuses,
} from "../../hooks/useInvites";
import { useAcceptFriendRequest, useDeclineFriendRequest, useFriendRequestStatuses } from "../../hooks/useFriends";
import type { NotificationRow } from "../../lib/api/notifications";
import { colors, cardShadow } from "../../constants/theme";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { resolveNotificationTarget } from "../../lib/notificationTarget";
import GradientFill from "../../components/GradientFill";
import { SkeletonCardRows } from "../../components/Skeleton";
import { navigateIntoTab } from "../../navigation/RootNavigator";

type Nav = CompositeNavigationProp<
  NativeStackNavigationProp<HomeStackParamList, "Notifications">,
  BottomTabNavigationProp<MainTabParamList>
>;

const TYPE_META: Record<string, { icon: keyof typeof Ionicons.glyphMap; color: string; bg: string }> = {
  game_join_request: { icon: "person-add", get color() { return colors.primary; }, bg: "bg-primary-light" },
  squad_join_request: { icon: "person-add", get color() { return colors.primary; }, bg: "bg-primary-light" },
  team_join_request: { icon: "person-add", get color() { return colors.primary; }, bg: "bg-primary-light" },
  game_join_approved: { icon: "checkmark-circle", color: "#16A34A", bg: "bg-green-50" },
  squad_join_approved: { icon: "checkmark-circle", color: "#16A34A", bg: "bg-green-50" },
  team_join_approved: { icon: "checkmark-circle", color: "#16A34A", bg: "bg-green-50" },
  team_approved: { icon: "checkmark-circle", color: "#16A34A", bg: "bg-green-50" },
  game_join_declined: { icon: "close-circle", color: "#DC2626", bg: "bg-red-50" },
  squad_join_declined: { icon: "close-circle", color: "#DC2626", bg: "bg-red-50" },
  team_join_declined: { icon: "close-circle", color: "#DC2626", bg: "bg-red-50" },
  team_rejected: { icon: "close-circle", color: "#DC2626", bg: "bg-red-50" },
  game_removed: { icon: "exit-outline", color: "#DC2626", bg: "bg-red-50" },
  squad_removed: { icon: "exit-outline", color: "#DC2626", bg: "bg-red-50" },
  team_removed: { icon: "exit-outline", color: "#DC2626", bg: "bg-red-50" },
  game_cancelled: { icon: "alert-circle", color: "#DC2626", bg: "bg-red-50" },
  scorer_assigned: { icon: "clipboard", get color() { return colors.primary; }, bg: "bg-primary-light" },
  team_pending_approval: { icon: "hourglass", color: "#D97706", bg: "bg-yellow-50" },
  game_invite: { icon: "mail", color: "#4F72FF", bg: "bg-blue-50" },
  squad_invite: { icon: "mail", color: "#4F72FF", bg: "bg-blue-50" },
  team_invite: { icon: "mail", color: "#4F72FF", bg: "bg-blue-50" },
  event_invite: { icon: "mail", color: "#4F72FF", bg: "bg-blue-50" },
  game_invite_accepted: { icon: "checkmark-circle", color: "#16A34A", bg: "bg-green-50" },
  squad_invite_accepted: { icon: "checkmark-circle", color: "#16A34A", bg: "bg-green-50" },
  team_invite_accepted: { icon: "checkmark-circle", color: "#16A34A", bg: "bg-green-50" },
  event_invite_accepted: { icon: "checkmark-circle", color: "#16A34A", bg: "bg-green-50" },
  game_invite_declined: { icon: "close-circle", color: "#DC2626", bg: "bg-red-50" },
  squad_invite_declined: { icon: "close-circle", color: "#DC2626", bg: "bg-red-50" },
  team_invite_declined: { icon: "close-circle", color: "#DC2626", bg: "bg-red-50" },
  event_invite_declined: { icon: "close-circle", color: "#DC2626", bg: "bg-red-50" },
  community_reply: { icon: "chatbubble-ellipses", color: "#4F72FF", bg: "bg-blue-50" },
  followed_post: { icon: "chatbubble-ellipses", get color() { return colors.primary; }, bg: "bg-primary-light" },
  team_challenge_received: { icon: "football", get color() { return colors.primary; }, bg: "bg-primary-light" },
  team_challenge_accepted: { icon: "checkmark-circle", get color() { return colors.primary; }, bg: "bg-primary-light" },
  team_challenge_declined: { icon: "close-circle", color: "#DC2626", bg: "bg-red-50" },
  team_challenge_cancelled: { icon: "remove-circle", color: "#DC2626", bg: "bg-red-50" },
  team_fixture_confirmed: { icon: "calendar", get color() { return colors.primary; }, bg: "bg-primary-light" },
  friend_request: { icon: "person-add", get color() { return colors.primary; }, bg: "bg-primary-light" },
  friend_request_accepted: { icon: "checkmark-circle", color: "#16A34A", bg: "bg-green-50" },
  friend_request_declined: { icon: "close-circle", color: "#DC2626", bg: "bg-red-50" },
  friend_removed: { icon: "person-remove", color: "#DC2626", bg: "bg-red-50" },
  tournament_match_starting: { icon: "alarm", color: "#D97706", bg: "bg-yellow-50" },
  new_follower: { icon: "person-add", get color() { return colors.primary; }, bg: "bg-primary-light" },
  squad_new_follower: { icon: "person-add", get color() { return colors.primary; }, bg: "bg-primary-light" },
  squad_team_invite: { icon: "mail", color: "#4F72FF", bg: "bg-blue-50" },
  squad_team_invite_accepted: { icon: "checkmark-circle", color: "#16A34A", bg: "bg-green-50" },
  squad_team_invite_declined: { icon: "close-circle", color: "#DC2626", bg: "bg-red-50" },
  game_mention: { icon: "at", get color() { return colors.primary; }, bg: "bg-primary-light" },
  followed_activity: { icon: "pulse", get color() { return colors.primary; }, bg: "bg-primary-light" },
};
function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

// Every notification stores enough in `data` to know where it points —
// gameId covers games, tournaments, and team events (all surfaced on the
// game detail screen); squadId covers squad events; inviteId is only set on
// a team_invite, for its inline Approve/Decline below.
function resolveTarget(n: NotificationRow): { gameId?: string; squadId?: string; commentId?: string; inviteId?: string; challengeId?: string; friendRequestId?: string } {
  const data = (n.data ?? {}) as Record<string, unknown>;
  const value = (...keys: string[]) => {
    for (const key of keys) {
      const candidate = data[key];
      if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
    }
    return undefined;
  };
  return {
    gameId: value("gameId", "game_id"),
    squadId: value("squadId", "squad_id"),
    commentId: value("commentId", "comment_id"),
    inviteId: value("inviteId", "invite_id"),
    challengeId: value("challengeId", "challenge_id"),
    friendRequestId: value("friendRequestId", "friend_request_id"),
  };
}

function NotificationCard({
  notification,
  onPress,
  onDelete,
  inviteActions,
  resolvedInviteLabel,
}: {
  notification: NotificationRow;
  onPress: () => void;
  onDelete: () => void;
  // Only set for a still-pending team_invite/squad_invite — the notification
  // types that are acted on right here instead of just navigating away, so
  // the recipient can approve/decline without leaving this list.
  inviteActions?: { onApprove: () => void; onDecline: () => void; isResponding: boolean };
  // Set once that invite is no longer pending (accepted/declined, whether
  // just now or in an earlier visit) — shown in place of the Approve/
  // Decline buttons instead of leaving them clickable forever.
  resolvedInviteLabel?: "Approved" | "Declined";
}) {
  const meta = TYPE_META[notification.type ?? ""] ?? { icon: "notifications" as const, color: colors.muted, bg: "bg-gray-50" };
  const unread = !notification.is_read;

  // Brandbook notification row: icon circle, bold title, "body · time"
  // line, inline Approve / Decline pills, and a small trash icon. Unread rows
  // carry a soft Blaze tint.
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-start"
      style={{
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 13,
        marginBottom: 8,
        borderRadius: 18,
        backgroundColor: unread ? colors.primaryLight : colors.surface,
        borderWidth: 1,
        borderColor: unread ? "transparent" : colors.border,
        ...cardShadow,
      }}
    >
      <View className="items-center justify-center" style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surfaceRaised }}>
        <Ionicons name={meta.icon} size={17} color={colors.primaryDark} />
      </View>
      <View className="flex-1">
        <Text className="text-ink font-bold" style={{ fontSize: 13.5, lineHeight: 18 }} numberOfLines={2}>
          {notification.title}
        </Text>
        <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 2 }} numberOfLines={2}>
          {notification.body ? `${notification.body} · ` : ""}{timeAgo(notification.created_at)}
        </Text>
        {inviteActions && (
          <View className="flex-row" style={{ gap: 6, marginTop: 9 }}>
            <Pressable onPress={inviteActions.onApprove} disabled={inviteActions.isResponding}>
              {inviteActions.isResponding ? <ActivityIndicator size="small" color={colors.primary} /> : <BrandPill label="Approve" kind="pri" />}
            </Pressable>
            <Pressable onPress={inviteActions.onDecline} disabled={inviteActions.isResponding}>
              <BrandPill label="Decline" kind="line" />
            </Pressable>
          </View>
        )}
        {resolvedInviteLabel && (
          <View className="flex-row" style={{ marginTop: 8 }}>
            <BrandPill label={resolvedInviteLabel} kind={resolvedInviteLabel === "Approved" ? "soft" : "mute"} />
          </View>
        )}
      </View>
      <Pressable onPress={onDelete} hitSlop={10} accessibilityLabel="Delete notification">
        <Ionicons name="trash-outline" size={15} color={colors.muted} />
      </Pressable>
    </Pressable>
  );
}

export default function NotificationsScreen() {
  const navigation = useNavigation<Nav>();
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);

  const { data: notifications, isLoading, isRefetching, refetch } = useNotifications(userId);
  const markRead = useMarkNotificationRead(userId);
  const markAllRead = useMarkAllNotificationsRead(userId);
  const deleteNotif = useDeleteNotification(userId);
  const deleteAll = useDeleteAllNotifications(userId);
  const acceptTeamInvite = useAcceptTeamInvite();
  const declineTeamInvite = useDeclineTeamInvite();
  const acceptSquadInvite = useAcceptSquadInviteFromNotification();
  const declineSquadInvite = useDeclineSquadInviteFromNotification();
  const acceptFriendRequest = useAcceptFriendRequest();
  const declineFriendRequest = useDeclineFriendRequest();
  // Instant local overlay for "I just acted on this" — shows the resolved
  // label right away, before the status queries below have refetched. The
  // real, persisted source of truth is each invite's own status row (see
  // teamInviteStatuses/squadInviteStatuses) — without that, this map alone
  // would reset to empty the moment the screen remounts (e.g. navigating
  // away and back), leaving an already-resolved invite's Approve/Decline
  // buttons clickable again.
  const [respondedInvites, setRespondedInvites] = useState<Map<string, "accepted" | "declined">>(new Map());

  const teamInviteIds = (notifications ?? [])
    .filter((n) => n.type === "team_invite")
    .map((n) => resolveTarget(n).inviteId)
    .filter((id): id is string => !!id);
  const squadInviteIds = (notifications ?? [])
    .filter((n) => n.type === "squad_invite")
    .map((n) => resolveTarget(n).inviteId)
    .filter((id): id is string => !!id);
  const { data: teamInviteStatuses } = useTeamInviteStatuses(teamInviteIds);
  const { data: squadInviteStatuses } = useSquadInviteStatuses(squadInviteIds);
  const friendRequestIds = (notifications ?? [])
    .filter((n) => n.type === "friend_request")
    .map((n) => resolveTarget(n).friendRequestId)
    .filter((id): id is string => !!id);
  const { data: friendRequestStatuses } = useFriendRequestStatuses(friendRequestIds);

  const hasUnread = (notifications ?? []).some((n) => !n.is_read);

  // Shared by tapping the card itself and by approving an invite from it —
  // both land the user on whatever the notification is actually about.
  const navigateToTarget = (n: NotificationRow) => {
    // n.data (the jsonb column) never carries its own "type" — that's a
    // separate column on the row — so it's merged in here the same way
    // send_push_for_notification does for an OS push's payload, otherwise
    // resolveNotificationTarget can't tell a join request apart from any
    // other notification pointing at the same squad/game/event.
    const target = resolveNotificationTarget({ ...(n.data as object ?? {}), type: n.type });
    if (!target) return;

    switch (target.screen) {
      case "CommentThread":
        navigateIntoTab("Community", "CommentThread", target.params);
        break;
      case "GameChat":
        navigation.navigate("GameChat", target.params);
        break;
      case "TeamChat":
        navigation.navigate("TeamChat", target.params);
        break;
      case "SquadChat":
        navigation.navigate("SquadChat", target.params);
        break;
      case "EventChat":
        navigation.navigate("EventChat", target.params);
        break;
      case "DirectChat":
        navigation.navigate("DirectChat", target.params);
        break;
      case "PlayerProfile":
        navigation.navigate("PlayerProfile", target.params);
        break;
      case "SquadDetail":
        navigation.navigate("SquadDetail", target.params);
        break;
      case "SquadTeamInvite": {
        // The team's page (Manage tab) lists the invite with Accept /
        // Decline — Accept opens the same steps as "Add Team". The invite
        // list is refreshed first so a just-sent invite is never hidden
        // behind a cached copy.
        queryClient.invalidateQueries({ queryKey: ["pendingSquadInvites", target.params.squadId] });
        navigation.navigate("SquadDetail", { squadId: target.params.squadId, initialTab: "manage" });
        break;
      }
      case "GameDetail":
        navigation.navigate("GameDetail", target.params);
        break;
      case "TournamentMatches":
        navigation.navigate("TournamentMatches", target.params);
        break;
      case "EventDetail":
        navigation.navigate("EventDetail", target.params);
        break;
      case "VenueDetail":
        navigation.navigate("VenueDetail", target.params);
        break;
      case "TeamChallengeDetails":
        navigation.navigate("TeamChallengeDetails", target.params);
        break;
      case "TeamFixtureDetails":
        navigation.navigate("TeamFixtureDetails", target.params);
        break;
      case "VenueBookings":
        // Admin venue notifications are handled by AdminNotificationsScreen.
        break;
    }
  };

  const { visible: visibleNotifications, group } = useMemo(() => collapseNotifications(notifications), [notifications]);
  const withDuplicates = group;
  const isGroupUnread = (n: NotificationRow) => withDuplicates(n).some((d) => !d.is_read);
  // Team names for challenge notifications — the stored text is generic.
  const challengeIds = useMemo(
    () =>
      visibleNotifications
        .filter((n) => (n.type ?? "").startsWith("team_challenge"))
        .map((n) => resolveTarget(n).challengeId)
        .filter((id): id is string => !!id)
        .sort(),
    [visibleNotifications]
  );
  const { data: challengeNames } = useQuery({
    queryKey: ["challengeTeamNames", challengeIds],
    queryFn: () => fetchChallengeTeamNames(challengeIds),
    enabled: challengeIds.length > 0,
    staleTime: 60_000,
  });
  const withChallengeNames = (n: NotificationRow): NotificationRow => {
    const id = resolveTarget(n).challengeId;
    const names = id ? challengeNames?.[id] : undefined;
    if (!names) return n;
    // A cancelled confirmed fixture (cancel_team_fixture) can be called off
    // by either team, and its server text already names the team that did
    // it — don't overwrite it with the sender-cancelled wording below.
    const data = n.data as { fixtureId?: unknown } | null | undefined;
    if (n.type === "team_challenge_cancelled" && data && typeof data === "object" && data.fixtureId) return n;
    const body =
      n.type === "team_challenge_received"
        ? `${names.sender} challenged your team ${names.receiver} to a match.`
        : n.type === "team_challenge_accepted"
          ? `${names.receiver} accepted the challenge from ${names.sender}.`
          : n.type === "team_challenge_declined"
            ? `${names.receiver} declined the challenge from ${names.sender}.`
            : n.type === "team_challenge_cancelled"
              ? `${names.sender} cancelled its challenge to ${names.receiver}.`
              : n.body;
    return { ...n, body };
  };

  const handlePress = (n: NotificationRow) => {
    for (const d of withDuplicates(n)) if (!d.is_read) markRead.mutate(d.id);
    navigateToTarget(n);
  };

  const handleDeleteAll = () => {
    Alert.alert("Delete All Notifications", "Remove all your notifications? This can't be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete All",
        style: "destructive",
        onPress: () =>
          deleteAll.mutate(undefined, {
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not delete notifications.")),
          }),
      },
    ]);
  };

  const handleDelete = (n: NotificationRow) => {
    Alert.alert("Delete Notification", "Remove this notification?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          for (const d of withDuplicates(n)) deleteNotif.mutate(d.id);
        },
      },
    ]);
  };

  // Both team_invite and squad_invite notifications get the same inline
  // Approve/Decline treatment — just backed by a different pair of mutations.
  const handleApproveInvite = (n: NotificationRow, inviteId: string) => {
    const accept = n.type === "squad_invite" ? acceptSquadInvite : acceptTeamInvite;
    accept.mutate(inviteId, {
      onSuccess: () => {
        setRespondedInvites((prev) => new Map(prev).set(inviteId, "accepted"));
        if (!n.is_read) markRead.mutate(n.id);
        navigateToTarget(n);
      },
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not approve this request.")),
    });
  };

  const handleDeclineInvite = (n: NotificationRow, inviteId: string) => {
    const decline = n.type === "squad_invite" ? declineSquadInvite : declineTeamInvite;
    decline.mutate(inviteId, {
      onSuccess: () => {
        setRespondedInvites((prev) => new Map(prev).set(inviteId, "declined"));
        if (!n.is_read) markRead.mutate(n.id);
      },
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not decline this request.")),
    });
  };

  // Same "instant local overlay over the real persisted status" shape as
  // the invite handlers above, reusing the same respondedInvites map keyed
  // by the friend request's own id (ids never collide across notification
  // types, so one map covers both).
  const handleApproveFriendRequest = (n: NotificationRow, requestId: string) => {
    acceptFriendRequest.mutate(requestId, {
      onSuccess: () => {
        setRespondedInvites((prev) => new Map(prev).set(requestId, "accepted"));
        if (!n.is_read) markRead.mutate(n.id);
      },
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not accept this request.")),
    });
  };

  const handleDeclineFriendRequest = (n: NotificationRow, requestId: string) => {
    declineFriendRequest.mutate(requestId, {
      onSuccess: () => {
        setRespondedInvites((prev) => new Map(prev).set(requestId, "declined"));
        if (!n.is_read) markRead.mutate(n.id);
      },
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not decline this request.")),
    });
  };

  return (
    <View className="flex-1 bg-app">
      <BrandHeader style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 11 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => navigation.goBack()} />
          <BrandHeaderTitle
            title="Notifications"
            subtitle={`${notifications?.filter((item) => !item.is_read).length ?? 0} unread`}
          />
          {hasUnread && (
            <BrandHeaderPill label="Mark all read" onPress={() => markAllRead.mutate()} />
          )}
          {(notifications?.length ?? 0) > 0 && (
            <BrandIconButton icon="trash-outline" accessibilityLabel="Delete all notifications" onPress={deleteAll.isPending ? undefined : handleDeleteAll} />
          )}
        </View>
      </BrandHeader>
      <View style={{ height: 18 }} />

      {isLoading ? (
        <View className="px-5"><SkeletonCardRows /></View>
      ) : (
        <FlatList
          data={visibleNotifications}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 0, paddingBottom: 24 }}
          refreshControl={<PullToRefresh refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />}
          ListEmptyComponent={
            <View className="items-center mt-16" style={{ gap: 12 }}>
              <Ionicons name="notifications-outline" size={48} color={colors.border} />
              <Text className="text-ink font-black" style={{ fontSize: 19 }}>No notifications yet</Text>
              <Text className="text-muted text-sm text-center px-8">
                You'll see updates here when something happens with your games, squads, or
                tournaments.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const { inviteId, friendRequestId } = resolveTarget(item);
            const isInviteType = item.type === "team_invite" || item.type === "squad_invite";
            const isFriendRequestType = item.type === "friend_request";
            // Local "just acted on it" overlay wins instantly; otherwise fall
            // back to the invite's actual persisted status; default to
            // "pending" while that query hasn't loaded yet so the buttons
            // don't flash into a false "resolved" state on first render.
            const dbStatus = !inviteId
              ? undefined
              : item.type === "squad_invite"
                ? squadInviteStatuses?.[inviteId]
                : teamInviteStatuses?.[inviteId];
            const friendRequestDbStatus = friendRequestId ? friendRequestStatuses?.[friendRequestId] : undefined;
            const effectiveStatus = (inviteId ? respondedInvites.get(inviteId) : undefined) ?? dbStatus ?? "pending";
            const effectiveFriendRequestStatus =
              (friendRequestId ? respondedInvites.get(friendRequestId) : undefined) ?? friendRequestDbStatus ?? "pending";
            const isPendingInvite = isInviteType && !!inviteId && effectiveStatus === "pending";
            const isPendingFriendRequest = isFriendRequestType && !!friendRequestId && effectiveFriendRequestStatus === "pending";
            const resolvedInviteLabel =
              isInviteType && !!inviteId && effectiveStatus !== "pending"
                ? effectiveStatus === "accepted"
                  ? ("Approved" as const)
                  : ("Declined" as const)
                : isFriendRequestType && !!friendRequestId && effectiveFriendRequestStatus !== "pending"
                  ? effectiveFriendRequestStatus === "accepted"
                    ? ("Approved" as const)
                    : ("Declined" as const)
                  : undefined;
            const isResponding =
              (!!inviteId &&
                ((acceptTeamInvite.isPending && acceptTeamInvite.variables === inviteId) ||
                  (declineTeamInvite.isPending && declineTeamInvite.variables === inviteId) ||
                  (acceptSquadInvite.isPending && acceptSquadInvite.variables === inviteId) ||
                  (declineSquadInvite.isPending && declineSquadInvite.variables === inviteId))) ||
              (!!friendRequestId &&
                ((acceptFriendRequest.isPending && acceptFriendRequest.variables === friendRequestId) ||
                  (declineFriendRequest.isPending && declineFriendRequest.variables === friendRequestId)));
            return (
              <NotificationCard
                notification={withChallengeNames(isGroupUnread(item) ? { ...item, is_read: false } : item)}
                onPress={() => handlePress(item)}
                onDelete={() => handleDelete(item)}
                inviteActions={
                  isPendingInvite
                    ? {
                        onApprove: () => handleApproveInvite(item, inviteId!),
                        onDecline: () => handleDeclineInvite(item, inviteId!),
                        isResponding,
                      }
                    : isPendingFriendRequest
                      ? {
                          onApprove: () => handleApproveFriendRequest(item, friendRequestId!),
                          onDecline: () => handleDeclineFriendRequest(item, friendRequestId!),
                          isResponding,
                        }
                      : undefined
                }
                resolvedInviteLabel={resolvedInviteLabel}
              />
            );
          }}
        />
      )}
    </View>
  );
}
