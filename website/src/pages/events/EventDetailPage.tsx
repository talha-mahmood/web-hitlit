import { useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { colors } from "@app/constants/theme";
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
} from "@app/hooks/useEvents";
import { useEventChatUnreadCount } from "@app/hooks/useEventMessages";
import { useMyPendingEventInvite, useCreateEventInvite, useAcceptEventInvite, useDeclineEventInvite } from "@app/hooks/useInvites";
import { usePaymentStatusMap } from "@app/hooks/usePaymentReceipts";
import { buildEventShareUrl, shareWithLink } from "@app/lib/shareLinks";
import { useDismissedInvites } from "@app/lib/useDismissedInvites";
import { useAuthStore } from "@app/store/authStore";
import { useProfileStore } from "@app/store/profileStore";
import { hasEventEnded } from "@app/lib/api/events";
import { addMinutesWithOverflow, addDays, diffMinutes, dailyHoursForWindow } from "@app/lib/gameFormHelpers";
import { reverseGeocodeViaNominatim } from "@app/lib/locationPicker";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import type { Database } from "@app/types/database.types";
import { Alert } from "@/lib/alert";
import { Ionicon } from "@/components/icons/Icon";
import Spinner from "@/components/ui/Spinner";
import Modal from "@/components/ui/Modal";
import Switch from "@/components/ui/Switch";
import { SkeletonDetailHeader } from "@/components/ui/Skeleton";
import { ChatIcon } from "@/components/ui/Decor";
import { BrandButton } from "@/components/ui/Button";
import { BackLink } from "@/components/ui/PlainHeader";
import { BrandGameTile, BrandPill } from "@/components/home/BrandVisuals";
import { InviteUsersModal } from "@/components/games/GameModals";
import { LifecycleStatusPill, ShareButton, scheduleLifecycle } from "@/components/games/StatusParts";
import { InviteBanner } from "@/components/games/DetailParts";
import { OptionPickerModal, SelectTimeRangeModal } from "@/components/games/HubModals";
import { CoverImageBackdrop } from "@/components/create/CreateImagePickerCard";
import EditDescriptionModal from "@/components/create/EditDescriptionModal";
import PaymentSection from "@/components/create/PaymentSection";
import LocationMapPicker from "@/components/maps/LocationMapPicker";
import { InfoCardRow, ManageActionRow, ManageMemberAvatar, MemberListRow, PendingRequestRow } from "@/components/squads/SquadManageParts";
import { useAppNavigate, useGoBack } from "@/routes/navigation";
import { paths } from "@/routes/paths";

type Gender = Database["public"]["Enums"]["game_gender_type"];
type Tab = "HOME" | "MANAGE";

const formatDateOnly = (iso: string) => new Date(iso).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });
const formatTime = (date: string, time: string) => new Date(`${date}T${time}+05:00`).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", hour12: true });

// Port of EventDetailScreen (brandbook): a dark header with the event tile,
// condensed name, date · place, Open/Closed + Open To chips and the HOME /
// MANAGE tabs (MANAGE for the host and co-hosts only; ?tab=manage opens it).
// HOME: invite banner, the info card (date + time, location, open to, ID),
// About, members, Invite, Leave, and a non-member's Request to Join.
// MANAGE: block toggle, delete, join requests and member management.
export default function EventDetailPage() {
  const { eventId = "" } = useParams();
  const [search, setSearch] = useSearchParams();
  const navigate = useAppNavigate();
  const goBack = useGoBack(paths.events());
  const userId = useAuthStore((s) => s.session?.user.id);
  const myGender = useProfileStore((s) => s.profile?.gender);
  const [codeCopied, setCodeCopied] = useState(false);
  const [modal, setModal] = useState<null | "invite" | "location" | "gender" | "time" | "description">(null);
  const [confirmingLocation, setConfirmingLocation] = useState(false);

  const { data: event, isLoading, error } = useEventDetail(eventId);
  const { data: chatUnreadCount } = useEventChatUnreadCount(event?.id, userId);
  const joinEvent = useJoinEvent();
  const leaveEvent = useLeaveEvent();
  const disbandEvent = useDisbandEvent();
  const updateEvent = useUpdateEvent();
  const approveMember = useApproveMember(eventId);
  const rejectMember = useRejectMember(eventId);
  const removeMember = useRemoveMember(eventId);
  const setMemberHost = useSetMemberHost(eventId);
  const setJoinBlocked = useSetEventJoinBlocked();
  const { data: myEventInvite } = useMyPendingEventInvite(eventId, userId);
  const { isDismissed, dismiss } = useDismissedInvites();
  const createInvite = useCreateEventInvite(eventId);
  const acceptInvite = useAcceptEventInvite(eventId);
  const declineInvite = useDeclineEventInvite(eventId);
  const paymentStatuses = usePaymentStatusMap("event", eventId);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 pt-4 lg:px-8">
        <SkeletonDetailHeader />
      </div>
    );
  }
  if (error || !event) {
    return (
      <div className="flex min-h-[60dvh] flex-col items-center justify-center px-6">
        <p className="mb-2 font-display text-[22px] font-black text-ink">Event not found</p>
        <button type="button" onClick={goBack} className="font-medium text-primary hover:underline">
          Go back
        </button>
      </div>
    );
  }

  const activeMembers = event.event_members.filter((m) => m.status === "ACTIVE");
  const isClosedToJoins = event.join_requests_blocked;
  const isOwner = event.event_owner_id === userId;
  const myMember = userId ? event.event_members.find((m) => m.user_id === userId && m.status === "ACTIVE") : null;
  const isHost = myMember?.role === "host";
  const canManage = isOwner || isHost;
  const hasJoined = !!myMember;
  const canOpenChat = isOwner || hasJoined;
  const hasRequested = !!(userId && event.event_members.find((m) => m.user_id === userId && m.status === "PENDING"));
  const isGenderRestricted = event.gender !== "mixed" && (!myGender || myGender !== event.gender) && !hasJoined && !hasRequested;
  const pendingRequests = event.event_members.filter((m) => m.status === "PENDING");
  const isBusy = joinEvent.isPending || leaveEvent.isPending;
  const isApprovingOrRejecting = approveMember.isPending || rejectMember.isPending || removeMember.isPending;
  const hasEnded = hasEventEnded(event.event_date, event.end_date, event.end_time);
  const lifecycle = scheduleLifecycle(event.event_date, event.start_time, event.end_date, event.end_time);
  const timeNotSet = event.daily_hours == null;
  const timeLine = `${formatTime(event.event_date, event.start_time)} – ${formatTime(event.event_date, event.end_time)}`;
  const dateRange = event.end_date && event.end_date !== event.event_date ? `${formatDateOnly(event.event_date)} – ${formatDateOnly(event.end_date)}` : formatDateOnly(event.event_date);
  const genderLabel = event.gender === "male" ? "Male Only" : event.gender === "female" ? "Female Only" : canManage ? "Select Gender" : "Everyone";

  const tabs: Tab[] = canManage ? ["HOME", "MANAGE"] : ["HOME"];
  const requested = (search.get("tab") ?? "home").toUpperCase() as Tab;
  const activeTab: Tab = tabs.includes(requested) ? requested : "HOME";
  const setTab = (t: Tab) => setSearch(t === "HOME" ? {} : { tab: t.toLowerCase() }, { replace: true });

  const err = (fallback: string) => (e: unknown) => Alert.alert("Error", getFriendlyErrorMessage(e, fallback));
  const confirm = (title: string, message: string, cancel: string, ok: string, run: () => void, destructive = true) =>
    Alert.alert(title, message, [
      { text: cancel, style: "cancel" },
      { text: ok, style: destructive ? "destructive" : "default", onPress: run },
    ]);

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
  const confirmMapLocation = async (lat: number, lng: number) => {
    setConfirmingLocation(true);
    try {
      const label = await reverseGeocodeViaNominatim(lat, lng);
      updateEvent.mutate({ ...buildUpdateBase(), location: label });
      setModal(null);
    } catch (e) {
      Alert.alert("Error", getFriendlyErrorMessage(e, "Could not look up an address for this location."));
    } finally {
      setConfirmingLocation(false);
    }
  };
  const saveGender = (gender: Gender) => {
    updateEvent.mutate({ ...buildUpdateBase(), gender });
    setModal(null);
  };
  const saveTime = (startTime: string, endTime: string) => {
    const dailyHours = dailyHoursForWindow(startTime, endTime);
    const dayEnd = addMinutesWithOverflow(startTime, diffMinutes(startTime, endTime));
    const isMultiDay = !!event.end_date && event.end_date !== event.event_date;
    const endDateValue = isMultiDay ? event.end_date : dayEnd.daysOverflow > 0 ? addDays(event.event_date, dayEnd.daysOverflow) : null;
    updateEvent.mutate({ ...buildUpdateBase(), startTime: `${startTime}:00`, endTime: `${endTime}:00`, endDate: endDateValue, dailyHours });
    setModal(null);
  };

  const toggleJoinBlocked = () => {
    const next = !event.join_requests_blocked;
    confirm(
      next ? "Block New Join Requests?" : "Unblock New Join Requests?",
      next ? "No one will be able to request to join this event until you unblock it." : "Players will be able to request to join this event again.",
      "Cancel",
      next ? "Block" : "Unblock",
      () => setJoinBlocked.mutate({ eventId: event.id, blocked: next }, { onError: err("Could not update this setting. Try again.") }),
      next
    );
  };
  const manageHost = (id: string, name: string | null, currentlyHost: boolean) => {
    const label = name ?? "this member";
    confirm(
      currentlyHost ? "Remove as Co-host?" : "Make Co-host?",
      currentlyHost ? `${label} will lose co-host privileges and go back to being a regular member.` : `${label} will be able to manage members, edit the event, and everything else a co-host can do.`,
      "Cancel",
      currentlyHost ? "Remove Co-host" : "Make Co-host",
      () => setMemberHost.mutate({ eventMemberId: id, isHost: !currentlyHost }, { onError: err("Could not update co-host status.") }),
      currentlyHost
    );
  };
  const openMemberMenu = (id: string, name: string | null, currentlyHost: boolean) =>
    Alert.alert(name ?? "Member", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: currentlyHost ? "Remove as Co-host" : "Make Co-host", onPress: () => manageHost(id, name, currentlyHost) },
      {
        text: "Remove Member",
        style: "destructive",
        onPress: () =>
          confirm("Remove Member", `Remove ${name ?? "this member"} from the event? They won't be able to rejoin without sending a new request.`, "Cancel", "Remove", () =>
            removeMember.mutate(id, { onError: err("Could not remove member.") })
          ),
      },
    ]);
  const disband = () =>
    confirm("Delete Event", "This will permanently delete the event for everyone. This cannot be undone.", "Keep", "Delete", () =>
      disbandEvent.mutate(event.id, { onSuccess: goBack, onError: err("Could not delete event.") })
    );
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(event.event_code);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 1500);
    } catch {
      // clipboard blocked — the code is on screen
    }
  };

  const chips = [
    hasEventEnded(event.event_date, event.end_date, event.end_time) ? { label: "Ended", bg: "#5E5E73" } : event.join_requests_blocked ? { label: "Closed", bg: "#5E5E73" } : { label: "Open", bg: "#15803D" },
    { label: event.gender === "male" ? "Male Only" : event.gender === "female" ? "Female Only" : "Everyone", bg: "rgba(255,255,255,0.12)" },
  ];

  return (
    <div className="mx-auto max-w-7xl lg:px-8 lg:pt-6">
      <header className="brand-banner relative overflow-hidden rounded-b-[26px] px-4 pt-[calc(env(safe-area-inset-top)+12px)] lg:rounded-hero lg:px-8 lg:pt-6">
        {event.cover_url && (
          <>
            <CoverImageBackdrop uri={event.cover_url} />
            <div aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(11,11,20,0.35) 0%, rgba(11,11,20,0.55) 45%, rgba(11,11,20,0.94) 100%)" }} />
          </>
        )}
        <div className="relative">
          <div className="flex min-h-[38px] items-center justify-between gap-3">
            <BackLink fallback={paths.events()} light />
            <span className="font-sans-only flex-1 text-center text-[11px] font-bold uppercase tracking-[0.14em] text-[#FF7A45]">Event</span>
            <ShareButton iconOnly label="Share event" onPress={() => void shareWithLink(buildEventShareUrl(event.id), `${event.name} · Event ID: ${event.event_code}`)} />
            {canOpenChat && (
              <button
                type="button"
                aria-label="Open chat"
                onClick={() => navigate(paths.eventChat(event.id), { state: { eventName: event.name } })}
                className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-white/[0.12] bg-white/10 transition hover:bg-white/15"
              >
                <ChatIcon size={20} unreadCount={chatUnreadCount} />
              </button>
            )}
          </div>
          <div className="mt-4 flex items-center gap-3 sm:gap-4">
            <BrandGameTile id={event.id} sport={event.event_type} imageUrl={event.icon_url} size={54} />
            <div className="min-w-0 flex-1">
              <h1 className="line-clamp-2 pt-[3px] font-display text-[26px] font-black uppercase leading-none text-white sm:text-[34px]">{event.name}</h1>
              <p className="mt-[3px] truncate text-[11.5px] text-white/70">{[formatDateOnly(event.event_date), event.location].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {chips.map((c) => (
              <span key={c.label} className="flex h-5 items-center rounded-tag px-[7px] font-display text-[12px] font-extrabold uppercase tracking-[0.09em] text-white" style={{ backgroundColor: c.bg }}>
                {c.label}
              </span>
            ))}
            {lifecycle && <LifecycleStatusPill status={lifecycle} />}
          </div>
          <div role="tablist" aria-label="Event sections" className="-mx-4 mt-4 flex gap-5 border-t border-white/10 px-4 lg:-mx-8 lg:gap-7 lg:px-8">
            {tabs.map((t) => {
              const sel = t === activeTab;
              return (
                <button key={t} type="button" role="tab" aria-selected={sel} onClick={() => setTab(t)} className={`pt-3 font-display text-[15px] font-extrabold tracking-[0.09em] transition-colors ${sel ? "text-white" : "text-white/50 hover:text-white/80"}`}>
                  {t}
                  <span className={`mt-2.5 block h-[3px] rounded-sm ${sel ? "bg-blaze" : "bg-transparent"}`} />
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {activeTab === "HOME" && (
        <div className="pb-10">
          {/* No Accept/Decline once the event is over, or for a player the
              event's gender rule keeps out. */}
          {myEventInvite && !isDismissed(myEventInvite.id) && !hasEnded && !isGenderRestricted && (
            <InviteBanner
              text={`${myEventInvite.profiles?.full_name ?? "The host"} invited you to this event`}
              sub="Accept to join instantly — no approval needed."
              onDismiss={() => dismiss(myEventInvite.id)}
              busy={declineInvite.isPending || acceptInvite.isPending}
              accepting={acceptInvite.isPending}
              onAccept={() => acceptInvite.mutate(myEventInvite.id, { onError: err("Could not accept invite.") })}
              onDecline={() => confirm("Decline Invite", `Decline the invite to "${event.name}"?`, "Cancel", "Decline", () => declineInvite.mutate(myEventInvite.id, { onError: err("Could not decline invite.") }))}
            />
          )}

          <div className="grid gap-6 px-3.5 pt-5 lg:grid-cols-2 lg:px-0">
            <div>
              <div className="overflow-hidden rounded-[18px] border border-border bg-surface shadow-card">
                <InfoCardRow
                  first
                  icon="calendar-outline"
                  title={dateRange}
                  sub={timeNotSet ? (canManage ? "Select Time" : null) : timeLine}
                  subColor={timeNotSet ? colors.primaryDark : undefined}
                  onClick={canManage ? () => setModal("time") : undefined}
                />
                {(event.location || canManage) && <InfoCardRow icon="location-outline" title={event.location || "Set Location"} onClick={canManage ? () => setModal("location") : undefined} />}
                {(event.gender !== "mixed" || canManage) && <InfoCardRow icon="people-outline" title="Open To" sub={genderLabel} onClick={canManage ? () => setModal("gender") : undefined} />}
                {(isOwner || hasJoined) && (
                  <InfoCardRow
                    icon="copy-outline"
                    title="Event ID"
                    sub={event.event_code}
                    right={
                      <button type="button" onClick={copyCode} aria-label="Copy event ID">
                        <BrandPill label={codeCopied ? "Copied" : "Copy"} kind="soft" />
                      </button>
                    }
                  />
                )}
              </div>
              {/* Payment details + receipts (only when the host added payment details). */}
              <PaymentSection entityType="event" entityId={event.id} viewerKey={`${hasJoined}-${hasRequested}`} className="mt-6" />

              {(!!event.description || canManage) && (
                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => setModal("description")}
                  className="mt-6 block w-full rounded-[18px] border border-border bg-surface p-3.5 text-left shadow-card transition enabled:hover:border-primary/50"
                >
                  <span className="flex items-center gap-2">
                    <span className="flex-1 text-[17px] font-black text-ink">About this event</span>
                    {canManage && !!event.description ? <Ionicon name="create-outline" size={17} color={colors.primaryDark} /> : null}
                  </span>
                  {event.description ? (
                    <span className="mt-1.5 block whitespace-pre-line text-[13px] leading-[19px] text-ink">{event.description}</span>
                  ) : (
                    <span className="mt-1.5 block text-[13px] font-bold text-primary-dark">Add Description</span>
                  )}
                </button>
              )}
            </div>

            <section>
              <div className="mb-3 flex items-center gap-[7px]">
                <Ionicon name="people" size={17} color={colors.primaryDark} />
                <h2 className="flex-1 text-[18.5px] font-black text-ink">Members · {activeMembers.length}</h2>
              </div>
              <div className="overflow-hidden rounded-[18px] border border-border bg-surface shadow-card">
                {activeMembers.map((m, i) => {
                  const role = m.user_id === event.event_owner_id ? "Host" : m.role === "host" ? "Co-host" : "";
                  return <MemberListRow key={m.id} userId={m.user_id} paymentStatus={paymentStatuses.get(m.user_id)} first={i === 0} name={m.profiles?.full_name ?? "Member"} avatar={m.profiles?.avatar ?? null} role={role} onPress={() => navigate(paths.player(m.user_id))} />;
                })}
              </div>
              {(isOwner || hasJoined) && !hasEnded && <BrandButton label="Invite" kind="out" icon="person-add-outline" onClick={() => setModal("invite")} className="mt-3" />}

              {hasJoined && !isOwner && (
                <div className="mt-4">
                  {leaveEvent.isPending ? (
                    <div className="flex justify-center">
                      <Spinner />
                    </div>
                  ) : (
                    <BrandButton
                      label="Leave Event"
                      kind="dan"
                      onClick={() => userId && confirm("Leave Event", "Are you sure you want to leave?", "Stay", "Leave", () => leaveEvent.mutate({ eventId: event.id, userId }, { onError: err("Could not leave. Try again.") }))}
                    />
                  )}
                </div>
              )}

              {!hasJoined && (
                <div className="mt-6">
                  {isBusy ? (
                    <div className="flex justify-center py-2">
                      <Spinner />
                    </div>
                  ) : hasRequested ? (
                    <div className="flex flex-col gap-2">
                      <BrandButton label="Request Sent — Awaiting Host Approval" kind="soft" disabled />
                      <BrandButton
                        label="Cancel Request"
                        kind="dan"
                        onClick={() =>
                          userId &&
                          confirm("Cancel Request", "Withdraw your request to join this event?", "Keep Request", "Withdraw", () =>
                            leaveEvent.mutate({ eventId: event.id, userId }, { onError: err("Could not withdraw. Try again.") })
                          )
                        }
                      />
                    </div>
                  ) : hasEnded ? (
                    <BrandButton label="This Event Has Ended" kind="mute" disabled />
                  ) : isClosedToJoins ? (
                    <BrandButton label="Event is Closed" kind="mute" disabled />
                  ) : isGenderRestricted ? (
                    <p className="rounded-xl bg-surface-raised px-6 py-4 text-center font-semibold text-muted">
                      This event is open to {event.gender === "male" ? "male" : "female"} players only, so you can't request to join.
                    </p>
                  ) : (
                    <BrandButton label="Request to Join" loading={joinEvent.isPending} onClick={() => userId && !joinEvent.isPending && joinEvent.mutate({ eventId: event.id, userId, location: "" }, { onError: err("Could not send request. Try again.") })} />
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {activeTab === "MANAGE" && canManage && (
        <div className="flex flex-col gap-4 px-4 pb-10 pt-4 lg:px-0">
          <ManageActionRow
            icon="person-remove-outline"
            title="Block New Join Requests"
            subtitle="Prevent new users from requesting to join"
            right={setJoinBlocked.isPending ? <Spinner size={18} color={colors.danger} /> : <Switch checked={event.join_requests_blocked} onChange={toggleJoinBlocked} label="Block new join requests" />}
          />
          {disbandEvent.isPending ? (
            <div className="flex justify-center">
              <Spinner />
            </div>
          ) : (
            <ManageActionRow icon="trash-outline" title="Delete This Event" subtitle="Permanently delete this event" onPress={disband} right={<Ionicon name="chevron-forward" size={18} color={colors.muted} />} />
          )}

          {pendingRequests.length > 0 && (
            <section>
              <h2 className="mb-1 text-sm font-semibold text-ink">Join Requests ({pendingRequests.length})</h2>
              <p className="mb-2 text-xs text-muted">Approve members before they're added to the event.</p>
              {pendingRequests.map((m) => {
                const name = m.profiles?.full_name ?? null;
                return (
                  <PendingRequestRow
                    key={m.id}
                    name={name}
                    avatar={m.profiles?.avatar ?? null}
                    userId={m.user_id}
                    location={m.location ?? m.profiles?.city ?? null}
                    disabled={isApprovingOrRejecting}
                    onApprove={() => approveMember.mutate(m.id, { onError: err(`Could not approve ${name ?? "member"}.`) })}
                    onReject={() => confirm("Reject Request", `Reject ${name ?? "this player"}'s request to join?`, "Cancel", "Reject", () => rejectMember.mutate(m.id, { onError: err("Could not reject request.") }))}
                    onPressAvatar={() => navigate(paths.player(m.user_id))}
                  />
                );
              })}
            </section>
          )}

          <section>
            <h2 className="mb-3 text-sm font-semibold text-ink">Manage Members</h2>
            <div className="flex flex-wrap gap-3">
              {activeMembers.map((m) => {
                const rowIsOwner = m.user_id === event.event_owner_id;
                const name = m.profiles?.full_name ?? null;
                return (
                  <ManageMemberAvatar
                    key={m.id}
                    userId={m.user_id}
                    paymentStatus={paymentStatuses.get(m.user_id)}
                    name={name}
                    avatar={m.profiles?.avatar ?? null}
                    badge={rowIsOwner ? "Host" : m.role === "host" ? "Co-host" : null}
                    onOpenMenu={!rowIsOwner && !isApprovingOrRejecting ? () => openMemberMenu(m.id, name, m.role === "host") : undefined}
                    onPressAvatar={() => navigate(paths.player(m.user_id))}
                  />
                );
              })}
            </div>
          </section>
        </div>
      )}

      <InviteUsersModal
        sentInvite={{ kind: "event", targetId: event.id }}
        open={modal === "invite"}
        onClose={() => setModal(null)}
        title={`Invite Players · ${event.name}`}
        excludeIds={[event.event_owner_id, ...event.event_members.filter((m) => m.status === "ACTIVE" || m.status === "PENDING").map((m) => m.user_id)]}
        onInvite={async (user) => {
          if (!userId) return;
          await createInvite.mutateAsync({ invitedUserId: user.id, invitedBy: userId });
        }}
      />
      {canManage && (
        <>
          <Modal open={modal === "location"} onClose={() => setModal(null)} title="Set Location" maxWidth={420}>
            <LocationMapPicker onConfirm={confirmMapLocation} confirming={confirmingLocation} selectedLabel={event.location} />
          </Modal>
          <OptionPickerModal<Gender>
            open={modal === "gender"}
            onClose={() => setModal(null)}
            title="Select Gender"
            options={[
              { label: "Everyone", value: "mixed" },
              { label: "Male Only", value: "male" },
              { label: "Female Only", value: "female" },
            ]}
            value={event.gender}
            onChange={saveGender}
          />
          <EditDescriptionModal
            open={modal === "description"}
            onClose={() => setModal(null)}
            initialDescription={event.description ?? ""}
            description="Tell players what this event is about."
            submitting={updateEvent.isPending}
            onConfirm={(description) =>
              updateEvent.mutate({ ...buildUpdateBase(), description }, { onSuccess: () => setModal(null), onError: err("Could not save the description.") })
            }
          />
          <SelectTimeRangeModal
            open={modal === "time"}
            onClose={() => setModal(null)}
            initialStartTime={event.start_time}
            initialEndTime={event.end_time}
            description="Set your event's start time and end time."
            submitting={updateEvent.isPending}
            onConfirm={saveTime}
          />
        </>
      )}
    </div>
  );
}
