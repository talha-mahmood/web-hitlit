import { useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { colors } from "@app/constants/theme";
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
} from "@app/hooks/useSquads";
import { useSquadChatUnreadCount } from "@app/hooks/useSquadMessages";
import { useSquadFollowState, useToggleSquadFollow } from "@app/hooks/useSquadFollows";
import { usePendingSquadInvites, useRespondToSquadInvite } from "@app/hooks/useSquadTeamFill";
import { useMyPendingSquadInvite, useCreateSquadInvite, useAcceptSquadInvite, useDeclineSquadInvite } from "@app/hooks/useInvites";
import { useAddManualSquadMember, useRemoveManualSquadMember, useSquadManualMembers } from "@app/hooks/useManualPlayers";
import { usePaymentStatusMap } from "@app/hooks/usePaymentReceipts";
import { buildSquadShareUrl, shareWithLink } from "@app/lib/shareLinks";
import { useDismissedInvites } from "@app/lib/useDismissedInvites";
import { useAuthStore } from "@app/store/authStore";
import { useProfileStore } from "@app/store/profileStore";
import { hasSquadEnded } from "@app/lib/api/squads";
import { fetchTeamInviteAddTeamParams } from "@app/lib/api/squadTeamFill";
import { addMinutesWithOverflow, addDays, diffMinutes, dailyHoursForWindow } from "@app/lib/gameFormHelpers";
import { reverseGeocodeViaNominatim } from "@app/lib/locationPicker";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { classifySportKind } from "@app/lib/genericSportStats";
import type { SquadListItem } from "@app/lib/api/squads";
import type { Database } from "@app/types/database.types";
import { Alert } from "@/lib/alert";
import { Ionicon } from "@/components/icons/Icon";
import Spinner from "@/components/ui/Spinner";
import Modal from "@/components/ui/Modal";
import Switch from "@/components/ui/Switch";
import { SkeletonDetailHeader } from "@/components/ui/Skeleton";
import { ChatIcon } from "@/components/ui/Decor";
import { BrandButton } from "@/components/ui/Button";
import { BrandCourtArt, BrandPill } from "@/components/home/BrandVisuals";
import { CoverImageBackdrop } from "@/components/create/CreateImagePickerCard";
import EditDescriptionModal from "@/components/create/EditDescriptionModal";
import PaymentSection from "@/components/create/PaymentSection";
import { StickyActionBar } from "@/components/booking/BookingParts";
import { JoinRequestModal } from "@/components/games/JoinSheets";
import { AddManualMemberModal, InviteUsersModal, type ManualPlayerInput } from "@/components/games/GameModals";
import ManualPlayerEmailModal from "@/components/games/ManualPlayerEmailModal";
import { LifecycleStatusPill, ShareButton, scheduleLifecycle } from "@/components/games/StatusParts";
import { useChallengeFlow } from "@/components/challenges/useChallengeFlow";
import SquadTeamRatingCard from "@/components/squads/SquadTeamRatingCard";
import { InviteBanner } from "@/components/games/DetailParts";
import { OptionPickerModal, SelectTimeRangeModal } from "@/components/games/HubModals";
import LocationMapPicker from "@/components/maps/LocationMapPicker";
import { AddMemberByIdModal } from "@/components/squads/AddMemberById";
import { InfoCardRow, ManageActionRow, ManageMemberAvatar, MemberListRow, PendingRequestRow } from "@/components/squads/SquadManageParts";
import { useAppNavigate, useGoBack } from "@/routes/navigation";
import { paths } from "@/routes/paths";
import {
  SquadTeamTabBar,
  SquadTeamOverview,
  SquadTeamPlayers,
  SquadTeamMatches,
  SquadTeamTournaments,
  SquadTeamStatistics,
  SquadTeamCompare,
  type SquadTeamTab,
} from "@/components/squads/SquadTeamTabs";

type SkillLevel = Database["public"]["Enums"]["skill_level_type"];
type Gender = Database["public"]["Enums"]["game_gender_type"];

function skillLabel(skill: string | null): string {
  if (!skill) return "Any Level";
  return skill.charAt(0).toUpperCase() + skill.slice(1);
}
const formatDateOnly = (iso: string) => new Date(iso).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });
const formatTime = (date: string, time: string) => new Date(`${date}T${time}+05:00`).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", hour12: true });
function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

// Port of SquadDetailScreen (brandbook): a court-art hero with status chips,
// the condensed name, location and the tab bar; HOME has the members / spots
// stat cards, Invite, the info rows (level · open to, training time, ID),
// About and the member list; MANAGE (captain/hosts) has the block toggle,
// delete, game invites, join requests and member management. A 'team' squad
// adds the Overview…Compare tabs.
export default function SquadDetailPage() {
  const { squadId = "" } = useParams();
  const initialTab = useSearchParams()[0].get("tab");
  const navigate = useAppNavigate();
  const goBack = useGoBack(paths.squads);
  const userId = useAuthStore((s) => s.session?.user.id);
  const myGender = useProfileStore((s) => s.profile?.gender);
  const [codeCopied, setCodeCopied] = useState(false);
  const [modal, setModal] = useState<null | "join" | "invite" | "addById" | "addManual" | "location" | "level" | "gender" | "time" | "description">(null);
  const [teamTab, setTeamTab] = useState<SquadTeamTab>(initialTab === "manage" ? "manage" : "detail");
  const [confirmingLocation, setConfirmingLocation] = useState(false);

  const { data: squad, isLoading, error } = useSquadDetail(squadId);
  const { data: chatUnreadCount } = useSquadChatUnreadCount(squad?.id, userId);
  const joinSquad = useJoinSquad();
  const leaveSquad = useLeaveSquad();
  const disbandSquad = useDisbandSquad();
  const updateSquad = useUpdateSquad();
  const approveMember = useApproveMember(squadId);
  const rejectMember = useRejectMember(squadId);
  const removeMember = useRemoveMember(squadId);
  const setMemberHost = useSetMemberHost(squadId);
  const setJoinBlocked = useSetSquadJoinBlocked();
  const { data: mySquadInvite } = useMyPendingSquadInvite(squadId, userId);
  const { isDismissed, dismiss } = useDismissedInvites();
  const createInvite = useCreateSquadInvite(squadId);
  const acceptInvite = useAcceptSquadInvite(squadId);
  const declineInvite = useDeclineSquadInvite(squadId);
  const { data: gameInvites } = usePendingSquadInvites(squadId);
  const respondToGameInvite = useRespondToSquadInvite(squadId);
  const { data: followState } = useSquadFollowState(userId, squadId);
  const toggleFollow = useToggleSquadFollow(squadId, userId);
  const [openingInvite, setOpeningInvite] = useState(false);
  const { data: manualMembers = [] } = useSquadManualMembers(squadId);
  const addManualMember = useAddManualSquadMember(squadId);
  const removeManualMember = useRemoveManualSquadMember(squadId);
  const [addingManually, setAddingManually] = useState(false);
  const [manualMember, setManualMember] = useState<{ id: string; name: string } | null>(null);
  const paymentStatuses = usePaymentStatusMap("squad", squadId);
  const challengeFlow = useChallengeFlow(userId, squad?.group_type === "team");

  // "Invite Team" (one team slot of a game/tournament): accepting opens the
  // same Add Team steps as the slot's own Add Team button, with this team
  // already picked; the invite is marked accepted once the team is added.
  const acceptTeamSlotInvite = async (inviteId: string) => {
    if (openingInvite) return;
    setOpeningInvite(true);
    try {
      const { gameType: _gameType, ...addTeamParams } = await fetchTeamInviteAddTeamParams(inviteId);
      void _gameType;
      navigate(paths.addTeam(addTeamParams.gameId), { state: { addTeam: addTeamParams } });
    } catch (e) {
      Alert.alert("Invite", getFriendlyErrorMessage(e, "Could not open this invite."));
    } finally {
      setOpeningInvite(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 pt-4 lg:px-8 lg:pt-6">
        <SkeletonDetailHeader />
      </div>
    );
  }
  if (error || !squad) {
    return (
      <div className="flex flex-col items-center px-6 pt-32 text-center">
        <p className="mb-2 font-display text-[22px] font-black text-ink">Not found</p>
        <button type="button" onClick={goBack} className="font-medium text-primary hover:underline">
          Go back
        </button>
      </div>
    );
  }

  const screenLabel = squad.group_type === "team" ? "Team" : squad.group_type === "club" ? "Club" : squad.group_type === "training_camp" ? "Training Camp" : "Squad";
  const nounLower = screenLabel.toLowerCase();
  const isFollowable = squad.group_type === "team" || squad.group_type === "club";
  const activeMembers = squad.squad_members.filter((m) => m.status === "ACTIVE");
  // Manually added players take up spots too.
  const filledCount = activeMembers.length + manualMembers.length;
  const emptySlots = squad.max_players ? Math.max(0, squad.max_players - filledCount) : 0;
  const isFull = !!squad.max_players && filledCount >= squad.max_players;
  const isClosedToJoins = isFull || squad.join_requests_blocked;
  const isOwner = squad.squad_owner_id === userId;
  const myMemberRecord = userId ? squad.squad_members.find((m) => m.user_id === userId && m.status === "ACTIVE") : null;
  const isHost = myMemberRecord?.role === "host";
  const canManage = isOwner || isHost;
  const effectiveTab: SquadTeamTab = teamTab === "manage" && !canManage ? "detail" : teamTab;
  const hasJoined = !!myMemberRecord;
  const hasRequested = !!userId && squad.squad_members.some((m) => m.user_id === userId && m.status === "PENDING");
  const isGenderRestricted = squad.gender !== "mixed" && (!myGender || myGender !== squad.gender) && !hasJoined && !hasRequested;
  const pendingRequests = squad.squad_members.filter((m) => m.status === "PENDING");
  const isBusy = joinSquad.isPending || leaveSquad.isPending || disbandSquad.isPending;
  const isApprovingOrRejecting = approveMember.isPending || rejectMember.isPending || removeMember.isPending;
  const isTeamGroup = squad.group_type === "team";
  const teamSportKind = isTeamGroup ? classifySportKind(squad.sports?.name) : null;

  const isTrainingCamp = squad.group_type === "training_camp";
  const hasEnded = isTrainingCamp && hasSquadEnded(squad.start_date, squad.end_date, squad.end_time);
  const lifecycle = isTrainingCamp ? scheduleLifecycle(squad.start_date, squad.start_time, squad.end_date, squad.end_time) : null;
  const timeNotSet = isTrainingCamp && squad.daily_hours == null;
  const dateRange =
    squad.start_date && squad.end_date && squad.end_date !== squad.start_date
      ? `${formatDateOnly(squad.start_date)} – ${formatDateOnly(squad.end_date)}`
      : squad.start_date
        ? formatDateOnly(squad.start_date)
        : null;
  const timeLine = squad.start_date && squad.start_time && squad.end_time ? `${formatTime(squad.start_date, squad.start_time)} – ${formatTime(squad.start_date, squad.end_time)}` : null;
  const squadSkillLabel = squad.skill_level ? skillLabel(squad.skill_level) : "Select Level";
  const genderLabel = squad.gender === "male" ? "Male Only" : squad.gender === "female" ? "Female Only" : "Select Gender";

  const err = (fallback: string) => (e: unknown) => Alert.alert("Error", getFriendlyErrorMessage(e, fallback));
  const confirm = (title: string, message: string, cancel: string, ok: string, run: () => void, destructive = true) =>
    Alert.alert(title, message, [
      { text: cancel, style: "cancel" },
      { text: ok, style: destructive ? "destructive" : "default", onPress: run },
    ]);

  const buildUpdateBase = () => ({
    squadId: squad.id,
    name: squad.name,
    skillLevel: squad.skill_level,
    location: squad.location ?? "",
    description: squad.description ?? "",
    gender: squad.gender,
  });
  const confirmMapLocation = async (lat: number, lng: number) => {
    setConfirmingLocation(true);
    try {
      const label = await reverseGeocodeViaNominatim(lat, lng);
      updateSquad.mutate({ ...buildUpdateBase(), location: label });
      setModal(null);
    } catch (e) {
      Alert.alert("Error", getFriendlyErrorMessage(e, "Could not look up an address for this location."));
    } finally {
      setConfirmingLocation(false);
    }
  };
  const saveLevel = (level: SkillLevel) => {
    updateSquad.mutate({ ...buildUpdateBase(), skillLevel: level });
    setModal(null);
  };
  const saveGender = (gender: Gender) => {
    updateSquad.mutate({ ...buildUpdateBase(), gender });
    setModal(null);
  };
  const saveTime = (startTime: string, endTime: string) => {
    const baseDate = squad.start_date ?? todayIso();
    const dailyHours = dailyHoursForWindow(startTime, endTime);
    const dayEnd = addMinutesWithOverflow(startTime, diffMinutes(startTime, endTime));
    const isMultiDay = !!squad.end_date && squad.end_date !== baseDate;
    const endDateValue = isMultiDay ? squad.end_date : dayEnd.daysOverflow > 0 ? addDays(baseDate, dayEnd.daysOverflow) : null;
    updateSquad.mutate({ ...buildUpdateBase(), startDate: baseDate, startTime: `${startTime}:00`, endTime: `${endTime}:00`, endDate: endDateValue, dailyHours }, { onError: err("Could not save the time.") });
    setModal(null);
  };

  const toggleJoinBlocked = () => {
    const next = !squad.join_requests_blocked;
    confirm(
      next ? "Block New Join Requests?" : "Unblock New Join Requests?",
      next ? `No one will be able to request to join this ${nounLower} until you unblock it.` : `Players will be able to request to join this ${nounLower} again.`,
      "Cancel",
      next ? "Block" : "Unblock",
      () => setJoinBlocked.mutate({ squadId: squad.id, blocked: next }, { onError: err("Could not update this setting. Try again.") }),
      next
    );
  };
  const remove = (id: string, name: string | null) =>
    confirm("Remove Member", `Remove ${name ?? "this member"} from the squad? They won't be able to rejoin without sending a new request.`, "Cancel", "Remove", () =>
      removeMember.mutate(id, { onError: err("Could not remove member.") })
    );
  const manageHost = (id: string, name: string | null, currentlyHost: boolean) => {
    const label = name ?? "this member";
    confirm(
      currentlyHost ? "Remove as Host?" : "Make Squad Host?",
      currentlyHost ? `${label} will lose host privileges and go back to being a regular member.` : `${label} will be able to manage members, edit the squad, and everything else a host can do.`,
      "Cancel",
      currentlyHost ? "Remove Host" : "Make Host",
      () => setMemberHost.mutate({ squadMemberId: id, isHost: !currentlyHost }, { onError: err("Could not update host status.") }),
      currentlyHost
    );
  };
  const openMemberMenu = (id: string, name: string | null, currentlyHost: boolean) =>
    Alert.alert(name ?? "Member", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: currentlyHost ? "Remove as Host" : "Make Squad Host", onPress: () => manageHost(id, name, currentlyHost) },
      { text: "Remove Member", style: "destructive", onPress: () => remove(id, name) },
    ]);
  const disband = () =>
    confirm(`Disband ${screenLabel}`, `This will permanently disband the ${nounLower} for everyone. This cannot be undone.`, "Keep", "Disband", () =>
      disbandSquad.mutate(squad.id, { onSuccess: goBack, onError: err("Could not disband.") })
    );
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(squad.squad_code);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 1500);
    } catch {
      // clipboard blocked — the code is on screen
    }
  };

  const addManualPlayers = async (players: ManualPlayerInput[]) => {
    setAddingManually(true);
    let added = 0;
    try {
      for (const { name, email } of players) {
        await addManualMember.mutateAsync({ name, email });
        added++;
      }
      setModal(null);
    } catch (e) {
      if (added > 0) {
        Alert.alert("Some Players Weren't Added", `Added ${added} of ${players.length} player(s). ${getFriendlyErrorMessage(e, "Could not add the rest.")}`);
        setModal(null);
      } else {
        Alert.alert("Error", getFriendlyErrorMessage(e, "Could not add the player(s)."));
      }
    } finally {
      setAddingManually(false);
    }
  };

  // Any team (in a sport with challenge formats) that isn't mine can be
  // challenged from its page, next to Join.
  const challenge = challengeFlow.cardProps({
    ...squad,
    profiles: squad.profiles ? { ...squad.profiles, latitude: null, longitude: null, city: null } : null,
  } as SquadListItem);
  const cancelRequest = () =>
    userId &&
    confirm("Cancel Request", `Withdraw your request to join this ${nounLower}?`, "Keep Request", "Withdraw", () =>
      leaveSquad.mutate({ squadId: squad.id, userId }, { onError: err("Could not withdraw. Try again.") })
    );

  const heroChips = [
    hasEnded ? { label: "Ended", bg: "#5E5E73" } : isClosedToJoins ? { label: "Full", bg: "#B45309" } : { label: "Open", bg: "#15803D" },
    { label: [screenLabel, squad.sports?.name ?? squad.custom_sport_name, squad.training_camp_type].filter(Boolean).join(" · "), bg: "rgba(11,11,20,0.7)", outline: true },
  ];

  return (
    <div className="mx-auto max-w-7xl lg:px-8 lg:pt-6">
      <header className="relative overflow-hidden rounded-b-[26px] bg-obsidian lg:rounded-hero">
        {squad.cover_url ? <CoverImageBackdrop uri={squad.cover_url} /> : <BrandCourtArt sport={squad.sports?.name} />}
        <div aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(11,11,20,0.3) 0%, rgba(11,11,20,0.45) 40%, rgba(11,11,20,0.94) 100%)" }} />
        <div className="relative px-4 pt-[calc(env(safe-area-inset-top)+10px)] lg:px-8 lg:pt-6">
          <div className="flex items-center gap-2">
            <button type="button" onClick={goBack} aria-label="Back" className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-white/[0.12] bg-[rgba(11,11,20,0.55)] backdrop-blur-sm transition hover:bg-[rgba(11,11,20,0.75)]">
              <Ionicon name="chevron-back" size={20} color="#F4F3F0" />
            </button>
            <span className="flex-1" />
            <ShareButton iconOnly label={`Share ${nounLower}`} onPress={() => void shareWithLink(buildSquadShareUrl(squad.id), `${squad.name} · ID: ${squad.squad_code}`)} />
            {isFollowable && !isOwner && !!userId && (
              <button
                type="button"
                onClick={() => toggleFollow.mutate(!followState?.isFollowing, { onError: (e) => Alert.alert("Error", getFriendlyErrorMessage(e, "Could not update follow.")) })}
                disabled={toggleFollow.isPending}
                aria-label={followState?.isFollowing ? `Unfollow ${nounLower}` : `Follow ${nounLower}`}
                className={`flex h-[38px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold text-white transition ${followState?.isFollowing ? "border border-white/[0.12] bg-[rgba(11,11,20,0.55)] backdrop-blur-sm hover:bg-[rgba(11,11,20,0.75)]" : "font-sans-only bg-brand hover:brightness-105"}`}
              >
                {toggleFollow.isPending ? (
                  <Spinner size={16} color="#FFFFFF" />
                ) : followState?.isFollowing ? (
                  <><Ionicon name="heart" size={15} color="#FF5A1F" />Following</>
                ) : (
                  <><Ionicon name="heart-outline" size={15} color="#FFFFFF" />Follow</>
                )}
              </button>
            )}
            {(isOwner || hasJoined) && (
              <button
                type="button"
                aria-label="Open chat"
                onClick={() => navigate(paths.squadChat(squad.id), { state: { squadName: squad.name } })}
                className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-white/[0.12] bg-[rgba(11,11,20,0.55)] backdrop-blur-sm transition hover:bg-[rgba(11,11,20,0.75)]"
              >
                <ChatIcon size={20} unreadCount={chatUnreadCount} />
              </button>
            )}
          </div>
          <div className="mt-11 lg:mt-20">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {heroChips.map((c) => (
                <span key={c.label} className={`flex h-5 items-center rounded-tag px-[7px] font-display text-[12px] font-extrabold uppercase tracking-[0.09em] text-white ${c.outline ? "border border-white/25" : ""}`} style={{ backgroundColor: c.bg }}>
                  {c.label}
                </span>
              ))}
              {lifecycle && <LifecycleStatusPill status={lifecycle} />}
            </div>
            <h1 className="line-clamp-2 pt-1 font-display text-[36px] font-black uppercase leading-[0.95] text-white lg:text-[48px]">{squad.name}</h1>
            {(squad.location || canManage) && (
              <button type="button" disabled={!canManage} onClick={() => setModal("location")} className="mt-1.5 flex max-w-full items-center gap-[5px] text-left enabled:hover:underline">
                <Ionicon name="location-outline" size={12} color="rgba(255,255,255,0.7)" />
                <span className="truncate text-[11.5px]" style={{ color: squad.location ? "rgba(255,255,255,0.7)" : "#FF7A45" }}>
                  {squad.location || "Set Location"}
                </span>
              </button>
            )}
          </div>
          <SquadTeamTabBar value={effectiveTab} onChange={setTeamTab} showStatistics={teamSportKind === "cricket"} showManage={canManage} fullTeamTabs={isTeamGroup} />
        </div>
      </header>

      {effectiveTab === "detail" && (
        <>
          <div className={hasJoined ? "pb-10" : "pb-4"}>
            {mySquadInvite && !isDismissed(mySquadInvite.id) && (
              <InviteBanner
                text={`${mySquadInvite.profiles?.full_name ?? "The owner"} invited you to this squad`}
                sub="Accept to join instantly — no approval needed."
                onDismiss={() => dismiss(mySquadInvite.id)}
                busy={declineInvite.isPending || acceptInvite.isPending}
                accepting={acceptInvite.isPending}
                onAccept={() => acceptInvite.mutate(mySquadInvite.id, { onError: err("Could not accept invite.") })}
                onDecline={() => confirm("Decline Invite", `Decline the invite to "${squad.name}"?`, "Cancel", "Decline", () => declineInvite.mutate(mySquadInvite.id, { onError: err("Could not decline invite.") }))}
              />
            )}

            <div className="grid gap-6 px-3.5 pt-5 lg:grid-cols-2 lg:px-0">
              <div>
                <div className="flex gap-2.5">
                  <div className="flex-1 rounded-[18px] border border-border bg-surface p-3 shadow-card">
                    <p className="font-display text-[28px] font-black leading-none text-ink">
                      {filledCount}
                      {squad.max_players ? <span className="font-sans text-[11px] font-normal not-italic text-muted">/{squad.max_players}</span> : null}
                    </p>
                    <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Members</p>
                  </div>
                  {!!squad.max_players && (
                    <div className="flex-1 rounded-[18px] border border-border bg-surface p-3 shadow-card">
                      <p className="font-display text-[28px] font-black leading-none" style={{ color: emptySlots > 0 ? colors.primaryDark : colors.muted }}>
                        {emptySlots}
                      </p>
                      <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Spots Left</p>
                    </div>
                  )}
                  {isFollowable && (
                    <div className="flex-1 rounded-[18px] border border-border bg-surface p-3 shadow-card">
                      <p className="font-display text-[28px] font-black leading-none text-ink">{followState?.followerCount ?? 0}</p>
                      <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{(followState?.followerCount ?? 0) === 1 ? "Follower" : "Followers"}</p>
                    </div>
                  )}
                </div>

                {isTeamGroup && <SquadTeamRatingCard squad={squad} />}

                {(isOwner || hasJoined) && !hasEnded && <BrandButton label="Invite" kind="out" icon="person-add-outline" onClick={() => setModal("invite")} className="mt-3" />}

                <div className="mt-3 overflow-hidden rounded-[18px] border border-border bg-surface shadow-card">
                  <InfoCardRow
                    first
                    icon="flash"
                    title="Skill Level · Open To"
                    sub={`${squadSkillLabel} · ${genderLabel}`}
                    onClick={canManage ? () => setModal("level") : undefined}
                    right={
                      canManage ? (
                        <button type="button" onClick={() => setModal("gender")} aria-label="Set who it's open to">
                          <BrandPill label="Open To" kind="soft" />
                        </button>
                      ) : null
                    }
                  />
                  {isTrainingCamp && (!timeNotSet || canManage) && (
                    <InfoCardRow icon="calendar-outline" title="Training time" sub={timeNotSet ? "Select Time" : (timeLine ?? "")} subColor={timeNotSet ? colors.primaryDark : undefined} onClick={canManage ? () => setModal("time") : undefined} />
                  )}
                  {(isOwner || hasJoined) && (
                    <InfoCardRow
                      icon="copy-outline"
                      title={`${screenLabel} ID`}
                      sub={squad.squad_code}
                      right={
                        <button type="button" onClick={copyCode} aria-label={`Copy ${nounLower} ID`}>
                          <BrandPill label={codeCopied ? "Copied" : "Copy"} kind="soft" />
                        </button>
                      }
                    />
                  )}
                </div>
                {!!dateRange && <p className="mt-2 text-[11.5px] text-muted">{dateRange}</p>}

                {/* Payment details + receipts (only when the host added payment details). */}
                {squad.group_type !== "team" && <PaymentSection entityType="squad" entityId={squad.id} viewerKey={`${hasJoined}-${hasRequested}`} allowMonthlyRefresh={isTrainingCamp || squad.group_type === "club"} className="mt-6" />}

                {(!!squad.description || canManage) && (
                  <button
                    type="button"
                    disabled={!canManage}
                    onClick={() => setModal("description")}
                    className="mt-6 block w-full rounded-[18px] border border-border bg-surface p-3.5 text-left shadow-card transition enabled:hover:border-primary/50"
                  >
                    <span className="flex items-center gap-2">
                      <span className="flex-1 text-[17px] font-black text-ink">About this {nounLower}</span>
                      {canManage && !!squad.description ? <Ionicon name="create-outline" size={17} color={colors.primaryDark} /> : null}
                    </span>
                    {squad.description ? (
                      <span className="mt-1.5 block whitespace-pre-line text-[13px] leading-[19px] text-ink">{squad.description}</span>
                    ) : (
                      <span className="mt-1.5 block text-[13px] font-bold text-primary-dark">Add Description</span>
                    )}
                  </button>
                )}
              </div>

              <section>
                <div className="mb-3 flex items-center gap-[7px]">
                  <Ionicon name="people" size={17} color={colors.primaryDark} />
                  <h2 className="flex-1 text-[18.5px] font-black text-ink">
                    Members · {filledCount}
                    {squad.max_players ? `/${squad.max_players}` : ""}
                  </h2>
                  {!!squad.max_players && (emptySlots > 0 ? <BrandPill label={`${emptySlots} spot${emptySlots !== 1 ? "s" : ""} left`} kind="soft" /> : <BrandPill label="Full" kind="mute" />)}
                </div>
                <div className="overflow-hidden rounded-[18px] border border-border bg-surface shadow-card">
                  {activeMembers.map((m, i) => {
                    const isCap = m.user_id === squad.squad_owner_id;
                    const isHostRole = m.role === "host";
                    return (
                      <MemberListRow
                        key={m.id}
                        userId={m.user_id}
                        paymentStatus={paymentStatuses.get(m.user_id)}
                        first={i === 0}
                        name={m.profiles?.full_name ?? "Member"}
                        avatar={m.profiles?.avatar ?? null}
                        role={isCap ? "Captain" : isHostRole ? "Host" : "Member"}
                        pill={isCap ? <BrandPill label="Captain" kind="soft" /> : isHostRole ? <BrandPill label="Host" kind="line" /> : null}
                        onPress={() => navigate(paths.player(m.user_id))}
                      />
                    );
                  })}
                  {manualMembers.map((m, i) => (
                    <MemberListRow
                      key={m.id}
                      first={activeMembers.length === 0 && i === 0}
                      name={m.manual_name}
                      avatar={null}
                      role="Added manually"
                      pill={canManage ? <Ionicon name="mail-outline" size={17} color={colors.muted} /> : null}
                      onPress={canManage ? () => setManualMember({ id: m.id, name: m.manual_name }) : undefined}
                    />
                  ))}
                </div>

                {hasJoined && !isOwner && (
                  <div className="mt-6">
                    {leaveSquad.isPending ? (
                      <div className="flex justify-center">
                        <Spinner />
                      </div>
                    ) : (
                      <BrandButton
                        label={`Leave ${screenLabel}`}
                        kind="dan"
                        onClick={() => userId && confirm(`Leave ${screenLabel}`, "Are you sure you want to leave?", "Stay", "Leave", () => leaveSquad.mutate({ squadId: squad.id, userId }, { onError: err("Could not leave. Try again.") }))}
                      />
                    )}
                  </div>
                )}
              </section>
            </div>
          </div>

          {!hasJoined && (
            <StickyActionBar>
              {challenge.onChallenge ? (
                <div className="flex gap-2">
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    {isBusy ? (
                      <div className="flex h-12 items-center justify-center">
                        <Spinner />
                      </div>
                    ) : hasRequested ? (
                      <>
                        <BrandButton label="Requested" kind="soft" icon="time-outline" disabled />
                        <BrandButton label="Cancel Request" kind="dan" onClick={cancelRequest} />
                      </>
                    ) : isClosedToJoins ? (
                      <BrandButton label="Full" kind="mute" disabled />
                    ) : isGenderRestricted ? (
                      <BrandButton label={squad.gender === "male" ? "Male Only" : "Female Only"} kind="mute" disabled />
                    ) : (
                      <BrandButton label="Join" icon="person-add-outline" kind="out" onClick={() => userId && setModal("join")} />
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    {challenge.challengePending ? (
                      <>
                        <BrandButton label="Pending" kind="mute" icon="time-outline" disabled />
                        <BrandButton label="Cancel Challenge" kind="dan" onClick={challenge.onCancelChallenge} />
                      </>
                    ) : (
                      <BrandButton label="Challenge" icon="flash" onClick={challenge.onChallenge} />
                    )}
                  </div>
                </div>
              ) : isBusy ? (
                <div className="flex justify-center py-2">
                  <Spinner />
                </div>
              ) : hasRequested ? (
                <div className="flex flex-col gap-2">
                  <BrandButton label="Request Sent — Awaiting Captain Approval" kind="soft" disabled />
                  <BrandButton
                    label="Cancel Request"
                    kind="dan"
                    onClick={cancelRequest}
                  />
                </div>
              ) : hasEnded ? (
                <BrandButton label={`This ${screenLabel} Has Ended`} kind="mute" disabled />
              ) : isClosedToJoins ? (
                <BrandButton label={`${screenLabel} is Full`} kind="mute" disabled />
              ) : isGenderRestricted ? (
                <p className="rounded-xl bg-surface-raised px-6 py-4 text-center font-semibold text-muted">
                  This {nounLower} is open to {squad.gender === "male" ? "male" : "female"} players only, so you can't request to join.
                </p>
              ) : (
                <BrandButton label="Request to Join" onClick={() => userId && setModal("join")} />
              )}
            </StickyActionBar>
          )}
        </>
      )}

      {effectiveTab === "manage" && canManage && (
        <div className="flex flex-col gap-4 px-4 pb-10 pt-4 lg:px-0">
          <ManageActionRow
            icon="person-remove-outline"
            title="Block New Join Requests"
            subtitle="Prevent new users from requesting to join"
            right={setJoinBlocked.isPending ? <Spinner size={18} color={colors.danger} /> : <Switch checked={squad.join_requests_blocked} onChange={toggleJoinBlocked} label="Block new join requests" />}
          />
          {disbandSquad.isPending ? (
            <div className="flex justify-center">
              <Spinner />
            </div>
          ) : (
            <ManageActionRow icon="trash-outline" title={`Delete This ${screenLabel}`} subtitle={`Permanently delete this ${nounLower}`} onPress={disband} right={<Ionicon name="chevron-forward" size={18} color={colors.muted} />} />
          )}

          {(gameInvites?.length ?? 0) > 0 && (
            <section>
              <h2 className="mb-1 text-sm font-semibold text-ink">Game Invites ({gameInvites!.length})</h2>
              <p className="mb-2 text-xs text-muted">A host invited your {nounLower} to join their game or tournament.</p>
              {gameInvites!.map((invite) => (
                <div key={invite.id} className="mb-2 flex items-center gap-2.5 rounded-xl border border-border bg-surface px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{invite.games?.title ?? "Game"}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {invite.games?.game_type === "TOURNAMENT" ? "Tournament" : "Game"}
                      {invite.team_id && invite.games?.players_per_team ? ` · ${invite.games.players_per_team} players needed` : ""}
                    </p>
                  </div>
                  <BrandButton small kind="mute" label="Decline" disabled={respondToGameInvite.isPending || openingInvite} onClick={() => respondToGameInvite.mutate({ inviteId: invite.id, accept: false }, { onError: err("Could not respond to invite.") })} className="!w-auto" />
                  <BrandButton small label="Accept" disabled={respondToGameInvite.isPending || openingInvite} onClick={() => (invite.team_id ? void acceptTeamSlotInvite(invite.id) : respondToGameInvite.mutate({ inviteId: invite.id, accept: true }, { onError: err("Could not respond to invite.") }))} className="!w-auto" />
                </div>
              ))}
            </section>
          )}

          {pendingRequests.length > 0 && (
            <section>
              <h2 className="mb-1 text-sm font-semibold text-ink">Join Requests ({pendingRequests.length})</h2>
              <p className="mb-2 text-xs text-muted">Approve members before they're added to the {nounLower}.</p>
              {pendingRequests.map((m) => {
                const name = m.profiles?.full_name ?? null;
                return (
                  <PendingRequestRow
                    key={m.id}
                    name={name}
                    avatar={m.profiles?.avatar ?? null}
                    userId={m.user_id}
                    location={m.location ?? m.profiles?.city ?? null}
                    disabled={isApprovingOrRejecting || isFull}
                    onApprove={() => approveMember.mutate(m.id, { onError: err(`Could not approve ${name ?? "member"}.`) })}
                    onReject={() => confirm("Reject Request", `Reject ${name ?? "this player"}'s request to join?`, "Cancel", "Reject", () => rejectMember.mutate(m.id, { onError: err("Could not reject request.") }))}
                    onPressAvatar={() => navigate(paths.player(m.user_id))}
                  />
                );
              })}
              {isFull && <p className="mt-2 text-xs text-orange-600">{screenLabel} is full — reject remaining requests or remove a member to approve more.</p>}
            </section>
          )}

          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
              <h2 className="text-sm font-semibold text-ink">Manage Members</h2>
              {!hasEnded && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => (isFull ? Alert.alert(`${screenLabel} Full`, `This ${nounLower} is full.`) : setModal("addManual"))}
                    className="flex items-center gap-[5px] rounded-full border border-primary px-3 py-[9px] text-xs font-bold text-primary hover:bg-primary-light"
                  >
                    <Ionicon name="person-add-outline" size={14} color={colors.primary} />
                    Add Player Manually
                  </button>
                  <button type="button" onClick={() => setModal("addById")} className="flex items-center gap-[5px] rounded-full border border-primary px-3 py-[9px] text-xs font-bold text-primary hover:bg-primary-light">
                    <Ionicon name="key-outline" size={14} color={colors.primary} />
                    Add by ID
                  </button>
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-3">
              {activeMembers.map((m) => {
                const rowIsOwner = m.user_id === squad.squad_owner_id;
                const name = m.profiles?.full_name ?? null;
                return (
                  <ManageMemberAvatar
                    key={m.id}
                    userId={m.user_id}
                    paymentStatus={paymentStatuses.get(m.user_id)}
                    name={name}
                    avatar={m.profiles?.avatar ?? null}
                    badge={rowIsOwner ? "Captain" : m.role === "host" ? "Host" : null}
                    onOpenMenu={!rowIsOwner && !isApprovingOrRejecting ? () => openMemberMenu(m.id, name, m.role === "host") : undefined}
                    onPressAvatar={() => navigate(paths.player(m.user_id))}
                  />
                );
              })}
              {/* Manually added players: click the icon to add their Gmail (or remove them). */}
              {manualMembers.map((m) => (
                <ManageMemberAvatar key={m.id} name={m.manual_name} avatar={null} onPressAvatar={() => setManualMember({ id: m.id, name: m.manual_name })} />
              ))}
            </div>
          </section>
        </div>
      )}

      {isTeamGroup && effectiveTab !== "detail" && effectiveTab !== "manage" && (
        <div className="px-5 pb-12 pt-5 lg:px-0">
          {effectiveTab === "overview" && <SquadTeamOverview squad={squad} />}
          {effectiveTab === "players" && <SquadTeamPlayers squad={squad} isCricket={teamSportKind === "cricket"} />}
          {effectiveTab === "matches" && <SquadTeamMatches squad={squad} />}
          {effectiveTab === "tournaments" && <SquadTeamTournaments squad={squad} />}
          {effectiveTab === "statistics" && teamSportKind === "cricket" && <SquadTeamStatistics squad={squad} />}
          {effectiveTab === "compare" && <SquadTeamCompare squad={squad} />}
        </div>
      )}

      <JoinRequestModal
        open={modal === "join"}
        onClose={() => setModal(null)}
        submitting={joinSquad.isPending}
        title="Request to Join"
        subtitle="The captain must approve your request before you're added."
        onSubmit={(skillLevel, location) =>
          userId && joinSquad.mutate({ squadId: squad.id, userId, skillLevel, location }, { onSuccess: () => setModal(null), onError: err("Could not send request. Try again.") })
        }
      />
      {challengeFlow.modals}
      <AddManualMemberModal
        open={modal === "addManual"}
        onClose={() => setModal(null)}
        submitting={addingManually}
        maxPlayers={squad.max_players ? emptySlots : null}
        nameOptionSubtitle="Just type the player's name — they're added to the team right away. You can add their Gmail later (tap their icon) to keep their stats."
        onSubmit={(players) => void addManualPlayers(players)}
      />
      <ManualPlayerEmailModal
        open={!!manualMember}
        onClose={() => setManualMember(null)}
        kind="squad_manual"
        memberId={manualMember?.id ?? null}
        name={manualMember?.name ?? ""}
        removing={removeManualMember.isPending}
        onRemove={() => {
          const target = manualMember;
          if (!target) return;
          confirm("Remove Player", `Remove ${target.name} from this ${nounLower}?`, "Cancel", "Remove", () =>
            removeManualMember.mutate(target.id, { onSuccess: () => setManualMember(null), onError: err("Could not remove the player.") })
          );
        }}
      />
      <AddMemberByIdModal
        open={modal === "addById"}
        onClose={() => setModal(null)}
        squadId={squad.id}
        excludeUserIds={[squad.squad_owner_id, ...squad.squad_members.map((m) => m.user_id)]}
        disabledReason={isFull ? `This ${nounLower} is full.` : undefined}
      />
      <InviteUsersModal
        sentInvite={{ kind: "squad", targetId: squad.id }}
        open={modal === "invite"}
        onClose={() => setModal(null)}
        title={`Invite Players · ${squad.name}`}
        excludeIds={[squad.squad_owner_id, ...squad.squad_members.filter((m) => m.status === "ACTIVE" || m.status === "PENDING").map((m) => m.user_id)]}
        onInvite={async (user) => {
          if (!userId) return;
          await createInvite.mutateAsync({ invitedUserId: user.id, invitedBy: userId });
        }}
      />
      {canManage && (
        <>
          <Modal open={modal === "location"} onClose={() => setModal(null)} title="Set Location" maxWidth={420}>
            <LocationMapPicker onConfirm={confirmMapLocation} confirming={confirmingLocation} selectedLabel={squad.location} />
          </Modal>
          <OptionPickerModal<SkillLevel>
            open={modal === "level"}
            onClose={() => setModal(null)}
            title="Select Level"
            options={[
              { label: "Beginner", value: "beginner" },
              { label: "Intermediate", value: "intermediate" },
              { label: "Expert", value: "expert" },
            ]}
            value={squad.skill_level}
            onChange={saveLevel}
          />
          <OptionPickerModal<Gender>
            open={modal === "gender"}
            onClose={() => setModal(null)}
            title="Select Gender"
            options={[
              { label: "Everyone", value: "mixed" },
              { label: "Male Only", value: "male" },
              { label: "Female Only", value: "female" },
            ]}
            value={squad.gender}
            onChange={saveGender}
          />
          <EditDescriptionModal
            open={modal === "description"}
            onClose={() => setModal(null)}
            initialDescription={squad.description ?? ""}
            description={`Tell players what this ${nounLower} is about.`}
            submitting={updateSquad.isPending}
            onConfirm={(description) =>
              updateSquad.mutate({ ...buildUpdateBase(), description }, { onSuccess: () => setModal(null), onError: err("Could not save the description.") })
            }
          />
          {isTrainingCamp && (
            <SelectTimeRangeModal
              open={modal === "time"}
              onClose={() => setModal(null)}
              initialStartTime={squad.start_time ?? "09:00"}
              initialEndTime={squad.end_time ?? "11:00"}
              description="Set your training start time and end time."
              submitting={updateSquad.isPending}
              onConfirm={saveTime}
            />
          )}
        </>
      )}
    </div>
  );
}
