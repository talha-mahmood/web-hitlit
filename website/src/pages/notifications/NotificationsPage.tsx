import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { colors } from "@app/constants/theme";
import { useAuthStore } from "@app/store/authStore";
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications, useDeleteNotification, useDeleteAllNotifications } from "@app/hooks/useNotifications";
import {
  useAcceptTeamInvite,
  useDeclineTeamInvite,
  useAcceptSquadInviteFromNotification,
  useDeclineSquadInviteFromNotification,
  useTeamInviteStatuses,
  useSquadInviteStatuses,
} from "@app/hooks/useInvites";
import type { NotificationRow } from "@app/lib/api/notifications";
import { fetchChallengeTeamNames } from "@app/lib/api/teamChallenges";
import { collapseNotifications } from "@app/lib/collapseNotifications";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { Alert } from "@/lib/alert";
import { Ionicon } from "@/components/icons/Icon";
import Spinner from "@/components/ui/Spinner";
import { useAppNavigate } from "@/routes/navigation";
import { notificationPath } from "@/lib/notificationLinks";
import { SkeletonCardRows } from "@/components/ui/Skeleton";
import PlainHeader from "@/components/ui/PlainHeader";
import { BrandPill } from "@/components/home/BrandVisuals";

const TYPE_META: Record<string, { icon: string; color: string; bg: string }> = {
  game_join_request: { icon: "person-add", color: colors.primary, bg: "bg-primary-light" },
  squad_join_request: { icon: "person-add", color: colors.primary, bg: "bg-primary-light" },
  team_join_request: { icon: "person-add", color: colors.primary, bg: "bg-primary-light" },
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
  team_pending_approval: { icon: "hourglass", color: "#D97706", bg: "bg-yellow-50" },
  game_invite: { icon: "mail", color: "#4F72FF", bg: "bg-blue-50" },
  squad_invite: { icon: "mail", color: "#4F72FF", bg: "bg-blue-50" },
  team_invite: { icon: "mail", color: "#4F72FF", bg: "bg-blue-50" },
  game_invite_accepted: { icon: "checkmark-circle", color: "#16A34A", bg: "bg-green-50" },
  squad_invite_accepted: { icon: "checkmark-circle", color: "#16A34A", bg: "bg-green-50" },
  team_invite_accepted: { icon: "checkmark-circle", color: "#16A34A", bg: "bg-green-50" },
  game_invite_declined: { icon: "close-circle", color: "#DC2626", bg: "bg-red-50" },
  squad_invite_declined: { icon: "close-circle", color: "#DC2626", bg: "bg-red-50" },
  team_invite_declined: { icon: "close-circle", color: "#DC2626", bg: "bg-red-50" },
  community_reply: { icon: "chatbubble-ellipses", color: "#4F72FF", bg: "bg-blue-50" },
  followed_post: { icon: "chatbubble-ellipses", color: colors.primary, bg: "bg-primary-light" },
  team_challenge_received: { icon: "football", color: colors.primary, bg: "bg-primary-light" },
  team_challenge_accepted: { icon: "checkmark-circle", color: colors.primary, bg: "bg-primary-light" },
  team_challenge_declined: { icon: "close-circle", color: "#DC2626", bg: "bg-red-50" },
  team_challenge_cancelled: { icon: "remove-circle", color: "#DC2626", bg: "bg-red-50" },
  team_fixture_confirmed: { icon: "calendar", color: colors.primary, bg: "bg-primary-light" },
  scorer_assigned: { icon: "clipboard", color: colors.primary, bg: "bg-primary-light" },
  new_follower: { icon: "person-add", color: colors.primary, bg: "bg-primary-light" },
  squad_new_follower: { icon: "person-add", color: colors.primary, bg: "bg-primary-light" },
  squad_team_invite: { icon: "mail", color: "#4F72FF", bg: "bg-blue-50" },
  squad_team_invite_accepted: { icon: "checkmark-circle", color: "#16A34A", bg: "bg-green-50" },
  squad_team_invite_declined: { icon: "close-circle", color: "#DC2626", bg: "bg-red-50" },
  game_mention: { icon: "at", color: colors.primary, bg: "bg-primary-light" },
  followed_activity: { icon: "pulse", color: colors.primary, bg: "bg-primary-light" },
};

const challengeIdOf = (n: NotificationRow): string | undefined => {
  const data = (n.data ?? {}) as Record<string, unknown>;
  for (const key of ["challengeId", "challenge_id"]) {
    const v = data[key];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return undefined;
};
const DEFAULT_META = { icon: "notifications", color: colors.muted, bg: "bg-gray-50" };

function timeAgo(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function inviteIdOf(n: NotificationRow): string | undefined {
  const data = (n.data ?? {}) as Record<string, unknown>;
  for (const key of ["inviteId", "invite_id"]) {
    const v = data[key];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return undefined;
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
  inviteActions?: { onApprove: () => void; onDecline: () => void; isResponding: boolean };
  resolvedInviteLabel?: "Approved" | "Declined";
}) {
  const meta = TYPE_META[notification.type ?? ""] ?? DEFAULT_META;
  const unread = !notification.is_read;
  // Brandbook notification row: icon circle, bold title, "body · time"
  // line, inline Approve / Decline pills and a small trash icon. Unread rows
  // carry a soft Blaze tint.
  return (
    <div className={`relative mb-2 flex cursor-pointer items-start gap-3 rounded-[18px] border px-3.5 py-[13px] shadow-card lg:mb-4 lg:gap-4 lg:px-5 lg:py-4 transition hover:shadow-hero ${unread ? "border-transparent bg-primary-light" : "border-border bg-surface"}`}>
      <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-surface-raised lg:h-11 lg:w-11">
        <Ionicon name={meta.icon} size={17} color={colors.primaryDark} />
      </span>
      <div className="min-w-0 flex-1">
        <button type="button" onClick={onPress} className="line-clamp-2 text-left text-[13.5px] font-bold leading-[18px] text-ink lg:text-[15px] lg:leading-5 after:absolute after:inset-0 after:rounded-[18px] after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-primary">
          {notification.title}
          {unread && <span className="sr-only"> (unread)</span>}
        </button>
        <p className="mt-0.5 line-clamp-2 text-[11.5px] text-muted lg:mt-1 lg:text-[12.5px]">
          {notification.body ? `${notification.body} · ` : ""}
          {timeAgo(notification.created_at)}
        </p>
        {inviteActions && (
          <div className="relative z-10 mt-[9px] flex items-center gap-1.5">
            {inviteActions.isResponding ? (
              <Spinner size={16} />
            ) : (
              <button type="button" onClick={inviteActions.onApprove} className="transition hover:brightness-105">
                <BrandPill label="Approve" kind="pri" />
              </button>
            )}
            <button type="button" onClick={inviteActions.onDecline} disabled={inviteActions.isResponding} className="transition hover:brightness-95">
              <BrandPill label="Decline" kind="line" />
            </button>
          </div>
        )}
        {resolvedInviteLabel && (
          <div className="mt-2 flex">
            <BrandPill label={resolvedInviteLabel} kind={resolvedInviteLabel === "Approved" ? "soft" : "mute"} />
          </div>
        )}
      </div>
      <button type="button" aria-label="Delete notification" onClick={onDelete} className="relative z-10 rounded-full p-1 hover:bg-black/5">
        <Ionicon name="trash-outline" size={15} color={colors.muted} />
      </button>
    </div>
  );
}

// Port of NotificationsScreen: live list (realtime), tap → mark read and
// open what it's about, inline Approve/Decline for team & squad invites
// (status persists from the invite row), mark all read, delete one / all.
export default function NotificationsPage() {
  const navigate = useAppNavigate();
  const userId = useAuthStore((s) => s.session?.user.id);

  const { data: notifications, isLoading } = useNotifications(userId);
  const markRead = useMarkNotificationRead(userId);
  const markAllRead = useMarkAllNotificationsRead(userId);
  const deleteNotif = useDeleteNotification(userId);
  const deleteAll = useDeleteAllNotifications(userId);
  const acceptTeamInvite = useAcceptTeamInvite();
  const declineTeamInvite = useDeclineTeamInvite();
  const acceptSquadInvite = useAcceptSquadInviteFromNotification();
  const declineSquadInvite = useDeclineSquadInviteFromNotification();
  const [responded, setResponded] = useState<Map<string, "accepted" | "declined">>(new Map());

  const idsOf = (type: string) =>
    (notifications ?? [])
      .filter((n) => n.type === type)
      .map((n) => inviteIdOf(n))
      .filter((id): id is string => !!id);
  const { data: teamStatuses } = useTeamInviteStatuses(idsOf("team_invite"));
  const { data: squadStatuses } = useSquadInviteStatuses(idsOf("squad_invite"));
  const hasUnread = (notifications ?? []).some((n) => !n.is_read);
  const queryClient = useQueryClient();

  // Back-to-back identical notifications show as one entry (see
  // collapseNotifications); reading or deleting it covers the whole group.
  const { visible: visibleNotifications, group } = useMemo(() => collapseNotifications(notifications), [notifications]);
  const isGroupUnread = (n: NotificationRow) => group(n).some((d) => !d.is_read);
  // Team names for challenge notifications — the stored text is generic.
  const challengeIds = useMemo(
    () =>
      visibleNotifications
        .filter((n) => (n.type ?? "").startsWith("team_challenge"))
        .map(challengeIdOf)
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
    const id = challengeIdOf(n);
    const names = id ? challengeNames?.[id] : undefined;
    if (!names) return n;
    // A cancelled confirmed fixture can be called off by either team, and its
    // server text already names the team that did it.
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

  // Same payload → destination rules as the app (chats, fixtures,
  // challenges, tournament fixtures, events, venues…).
  const navigateToTarget = (n: NotificationRow) => {
    // A team-slot invite: refresh the team's invite list first so a just-sent
    // invite is never hidden behind a cached copy.
    if (n.type === "squad_team_invite") {
      const squadId = (n.data as { squadId?: string; squad_id?: string } | null)?.squadId ?? (n.data as { squad_id?: string } | null)?.squad_id;
      if (squadId) queryClient.invalidateQueries({ queryKey: ["pendingSquadInvites", squadId] });
    }
    const to = notificationPath(n.data);
    if (to) navigate(to);
  };

  const handlePress = (n: NotificationRow) => {
    for (const d of group(n)) if (!d.is_read) markRead.mutate(d.id);
    navigateToTarget(n);
  };

  const respond = (n: NotificationRow, inviteId: string, accept: boolean) => {
    const isSquad = n.type === "squad_invite";
    const m = accept ? (isSquad ? acceptSquadInvite : acceptTeamInvite) : isSquad ? declineSquadInvite : declineTeamInvite;
    m.mutate(inviteId, {
      onSuccess: () => {
        setResponded((prev) => new Map(prev).set(inviteId, accept ? "accepted" : "declined"));
        if (!n.is_read) markRead.mutate(n.id);
        if (accept) navigateToTarget(n);
      },
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, accept ? "Could not approve this request." : "Could not decline this request.")),
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-3.5 pt-[calc(env(safe-area-inset-top)+12px)] sm:px-6 lg:px-8 lg:pt-6">
      <PlainHeader
        flush
        crumbs={[{ label: "Home", to: "/" }]}
        title="Notifications"
        subtitle={`${(notifications ?? []).filter((n) => !n.is_read).length} unread`}
        right={
          <>
            {hasUnread && (
              <button type="button" onClick={() => markAllRead.mutate()} disabled={markAllRead.isPending} className="flex h-[34px] items-center rounded-full border border-white/[0.14] bg-white/10 px-3.5 text-[12.5px] font-bold text-white transition hover:bg-white/15">
                Mark all read
              </button>
            )}
            {(notifications?.length ?? 0) > 0 && (
              <button
                type="button"
                disabled={deleteAll.isPending}
                aria-label="Delete all notifications"
                title="Delete all"
                className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-white/[0.12] bg-white/10 transition hover:bg-white/15"
                onClick={() =>
                  Alert.alert("Delete All Notifications", "Remove all your notifications? This can't be undone.", [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Delete All",
                      style: "destructive",
                      onPress: () => deleteAll.mutate(undefined, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not delete notifications.")) }),
                    },
                  ])
                }
              >
                <Ionicon name="trash-outline" size={18} color="#FFFFFF" />
              </button>
            )}
          </>
        }
      />
      <div className="mb-[18px]" />

      {isLoading ? (
        <SkeletonCardRows />
      ) : (notifications ?? []).length === 0 ? (
        <div className="mt-16 flex flex-col items-center gap-3 text-center">
          <Ionicon name="notifications-outline" size={48} color={colors.border} />
          <p className="text-[19px] font-black text-ink">No notifications yet</p>
          <p className="px-8 text-sm text-muted">You'll see updates here when something happens with your games, squads, or tournaments.</p>
        </div>
      ) : (
        <div className="pb-6 sm:px-1.5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-4 lg:px-0">
          {visibleNotifications.map((item) => {
            const inviteId = inviteIdOf(item);
            const isInvite = item.type === "team_invite" || item.type === "squad_invite";
            const dbStatus = !inviteId ? undefined : item.type === "squad_invite" ? squadStatuses?.[inviteId] : teamStatuses?.[inviteId];
            const status = (inviteId ? responded.get(inviteId) : undefined) ?? dbStatus ?? "pending";
            const pending = isInvite && !!inviteId && status === "pending";
            const isResponding =
              !!inviteId &&
              [acceptTeamInvite, declineTeamInvite, acceptSquadInvite, declineSquadInvite].some((m) => m.isPending && m.variables === inviteId);
            return (
              <NotificationCard
                key={item.id}
                notification={withChallengeNames(isGroupUnread(item) ? { ...item, is_read: false } : item)}
                onPress={() => handlePress(item)}
                onDelete={() =>
                  Alert.alert("Delete Notification", "Remove this notification?", [
                    { text: "Cancel", style: "cancel" },
                    { text: "Delete", style: "destructive", onPress: () => group(item).forEach((d) => deleteNotif.mutate(d.id)) },
                  ])
                }
                inviteActions={pending ? { onApprove: () => respond(item, inviteId!, true), onDecline: () => respond(item, inviteId!, false), isResponding } : undefined}
                resolvedInviteLabel={isInvite && !!inviteId && status !== "pending" ? (status === "accepted" ? "Approved" : "Declined") : undefined}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
